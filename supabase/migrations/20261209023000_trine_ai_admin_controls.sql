-- TRINE AI administrator controls: global switch, model, prompt, output cap, mode costs and plan pricing/allowances.
create table if not exists public.trine_ai_settings (
  id boolean primary key default true check (id = true),
  enabled boolean not null default true,
  model text not null default 'gpt-4.1-mini',
  global_instructions text not null default '',
  max_output_tokens integer not null default 1200 check (max_output_tokens between 100 and 4000),
  mode_costs jsonb not null default '{"chat":1,"job":2,"proposal":2,"profile":2,"budget":3}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.trine_ai_settings (id) values (true) on conflict (id) do nothing;
alter table public.trine_ai_settings enable row level security;
revoke all on public.trine_ai_settings from anon, authenticated;
grant all on public.trine_ai_settings to service_role;

create or replace function public.get_trine_ai_admin_config()
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_uid uuid := auth.uid(); v_result jsonb;
begin
  if v_uid is null or not public.has_role(v_uid, 'admin') then raise exception 'Forbidden'; end if;
  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' from public.trine_ai_settings s where s.id=true),
    'plans', coalesce((select jsonb_agg(to_jsonb(p) order by p.sort_order) from public.trine_ai_plans p), '[]'::jsonb)
  ) into v_result;
  return v_result;
end; $$;

create or replace function public.update_trine_ai_admin_config(p_settings jsonb, p_plans jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_uid uuid := auth.uid(); v_plan jsonb; v_costs jsonb; v_model text; v_tokens integer;
begin
  if v_uid is null or not public.has_role(v_uid, 'admin') then raise exception 'Forbidden'; end if;
  if jsonb_typeof(p_settings) <> 'object' or jsonb_typeof(p_plans) <> 'array' then raise exception 'Invalid settings'; end if;
  v_costs := p_settings->'mode_costs';
  if jsonb_typeof(v_costs) <> 'object'
     or coalesce((v_costs->>'chat')::int,0) not between 1 and 5
     or coalesce((v_costs->>'job')::int,0) not between 1 and 5
     or coalesce((v_costs->>'proposal')::int,0) not between 1 and 5
     or coalesce((v_costs->>'profile')::int,0) not between 1 and 5
     or coalesce((v_costs->>'budget')::int,0) not between 1 and 5 then
    raise exception 'Mode costs must be between 1 and 5';
  end if;
  v_model := trim(coalesce(p_settings->>'model',''));
  if v_model = '' or length(v_model)>100 then raise exception 'Invalid model'; end if;
  v_tokens := (p_settings->>'max_output_tokens')::int;
  if v_tokens not between 100 and 4000 then raise exception 'Output token limit must be 100–4000'; end if;
  update public.trine_ai_settings set
    enabled = coalesce((p_settings->>'enabled')::boolean,true),
    model = v_model,
    global_instructions = left(coalesce(p_settings->>'global_instructions',''),4000),
    max_output_tokens = v_tokens,
    mode_costs = v_costs,
    updated_at = now()
  where id=true;
  for v_plan in select value from jsonb_array_elements(p_plans) loop
    if v_plan->>'plan_key' not in ('free','starter','pro','business') then raise exception 'Unknown plan'; end if;
    if (v_plan->>'monthly_price_cents')::int not between 0 and 100000
       or (v_plan->>'monthly_credits')::int not between 0 and 1000000 then raise exception 'Invalid plan values'; end if;
    update public.trine_ai_plans set
      display_name = left(coalesce(v_plan->>'display_name',plan_key),40),
      monthly_price_cents = (v_plan->>'monthly_price_cents')::int,
      monthly_credits = (v_plan->>'monthly_credits')::int,
      enabled = coalesce((v_plan->>'enabled')::boolean,true),
      updated_at=now()
    where plan_key=v_plan->>'plan_key';
  end loop;
  return public.get_trine_ai_admin_config();
end; $$;
revoke all on function public.get_trine_ai_admin_config() from public,anon;
revoke all on function public.update_trine_ai_admin_config(jsonb,jsonb) from public,anon;
grant execute on function public.get_trine_ai_admin_config() to authenticated;
grant execute on function public.update_trine_ai_admin_config(jsonb,jsonb) to authenticated;

create or replace function public.get_trine_ai_runtime_config()
returns jsonb language sql security definer set search_path=public,pg_temp as $$
  select jsonb_build_object(
    'enabled', s.enabled,
    'model', s.model,
    'global_instructions', s.global_instructions,
    'max_output_tokens', s.max_output_tokens,
    'mode_costs', s.mode_costs
  )
  from public.trine_ai_settings s where s.id=true;
$$;
revoke all on function public.get_trine_ai_runtime_config() from public,anon;
grant execute on function public.get_trine_ai_runtime_config() to authenticated, service_role;
