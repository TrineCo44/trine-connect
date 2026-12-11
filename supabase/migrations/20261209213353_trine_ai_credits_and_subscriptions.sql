-- TRINE AI monthly credit plans and atomic usage metering.
-- Subscription changes are written only by trusted server-side billing code.

create table if not exists public.trine_ai_plans (
  plan_key text primary key,
  display_name text not null,
  monthly_price_cents integer not null default 0 check (monthly_price_cents >= 0),
  monthly_credits integer not null check (monthly_credits >= 0),
  enabled boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.trine_ai_plans
  (plan_key, display_name, monthly_price_cents, monthly_credits, enabled, sort_order)
values
  ('free', 'Free', 0, 20, true, 0),
  ('starter', 'Starter', 499, 150, true, 1),
  ('pro', 'Pro', 999, 500, true, 2),
  ('business', 'Business', 1999, 1200, true, 3)
on conflict (plan_key) do update set
  display_name = excluded.display_name,
  monthly_price_cents = excluded.monthly_price_cents,
  monthly_credits = excluded.monthly_credits,
  enabled = excluded.enabled,
  sort_order = excluded.sort_order,
  updated_at = now();

create table if not exists public.trine_ai_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_key text not null references public.trine_ai_plans(plan_key),
  status text not null check (status in ('active', 'canceled', 'past_due', 'incomplete')),
  provider text,
  provider_customer_id text,
  provider_subscription_id text unique,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trine_ai_credit_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  month_start date not null,
  credits_used integer not null default 0 check (credits_used >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, month_start)
);

alter table public.trine_ai_plans enable row level security;
alter table public.trine_ai_subscriptions enable row level security;
alter table public.trine_ai_credit_usage enable row level security;

revoke all on public.trine_ai_plans from anon, authenticated;
revoke all on public.trine_ai_subscriptions from anon, authenticated;
revoke all on public.trine_ai_credit_usage from anon, authenticated;
grant all on public.trine_ai_plans to service_role;
grant all on public.trine_ai_subscriptions to service_role;
grant all on public.trine_ai_credit_usage to service_role;

create or replace function public.get_trine_ai_usage()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_plan_key text := 'free';
  v_plan_name text := 'Free';
  v_limit integer := 20;
  v_used integer := 0;
  v_month_start date := (date_trunc('month', now() at time zone 'utc'))::date;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select s.plan_key into v_plan_key
  from public.trine_ai_subscriptions s
  join public.trine_ai_plans p on p.plan_key = s.plan_key and p.enabled = true
  where s.user_id = v_user_id
    and s.status = 'active'
    and (s.current_period_end is null or s.current_period_end > now())
  limit 1;

  select p.display_name, p.monthly_credits
    into v_plan_name, v_limit
  from public.trine_ai_plans p
  where p.plan_key = v_plan_key and p.enabled = true;

  if v_limit is null then
    v_plan_key := 'free';
    v_plan_name := 'Free';
    v_limit := 20;
  end if;

  select coalesce(u.credits_used, 0) into v_used
  from public.trine_ai_credit_usage u
  where u.user_id = v_user_id and u.month_start = v_month_start;

  v_used := coalesce(v_used, 0);

  return jsonb_build_object(
    'plan_key', v_plan_key,
    'plan_name', v_plan_name,
    'credits_limit', v_limit,
    'credits_used', v_used,
    'credits_remaining', greatest(v_limit - v_used, 0),
    'month_start', v_month_start
  );
end;
$$;

create or replace function public.consume_trine_ai_credits(p_credits integer)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_usage jsonb;
  v_limit integer;
  v_month_start date := (date_trunc('month', now() at time zone 'utc'))::date;
  v_used integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_credits is null or p_credits < 1 or p_credits > 5 then
    raise exception 'Invalid credit amount';
  end if;

  v_usage := public.get_trine_ai_usage();
  v_limit := (v_usage ->> 'credits_limit')::integer;

  insert into public.trine_ai_credit_usage (user_id, month_start, credits_used)
  values (v_user_id, v_month_start, p_credits)
  on conflict (user_id, month_start) do update
    set credits_used = public.trine_ai_credit_usage.credits_used + excluded.credits_used,
        updated_at = now()
    where public.trine_ai_credit_usage.credits_used + excluded.credits_used <= v_limit
  returning credits_used into v_used;

  if v_used is null then
    return jsonb_build_object(
      'ok', false,
      'plan_key', v_usage ->> 'plan_key',
      'plan_name', v_usage ->> 'plan_name',
      'credits_limit', v_limit,
      'credits_used', (v_usage ->> 'credits_used')::integer,
      'credits_remaining', (v_usage ->> 'credits_remaining')::integer
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'plan_key', v_usage ->> 'plan_key',
    'plan_name', v_usage ->> 'plan_name',
    'credits_limit', v_limit,
    'credits_used', v_used,
    'credits_remaining', greatest(v_limit - v_used, 0)
  );
end;
$$;

create or replace function public.refund_trine_ai_credits(p_credits integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_month_start date := (date_trunc('month', now() at time zone 'utc'))::date;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_credits is null or p_credits < 1 or p_credits > 5 then
    raise exception 'Invalid credit amount';
  end if;

  update public.trine_ai_credit_usage
  set credits_used = greatest(credits_used - p_credits, 0),
      updated_at = now()
  where user_id = v_user_id and month_start = v_month_start;
end;
$$;

revoke all on function public.get_trine_ai_usage() from public, anon;
revoke all on function public.consume_trine_ai_credits(integer) from public, anon;
revoke all on function public.refund_trine_ai_credits(integer) from public, anon;
grant execute on function public.get_trine_ai_usage() to authenticated;
grant execute on function public.consume_trine_ai_credits(integer) to authenticated;
grant execute on function public.refund_trine_ai_credits(integer) to authenticated;
