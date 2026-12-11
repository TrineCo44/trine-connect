drop function if exists public.refund_trine_ai_credits(integer);

create or replace function public.refund_trine_ai_credits(_user_id uuid, p_credits integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_month_start date := (date_trunc('month', now() at time zone 'utc'))::date;
begin
  if _user_id is null then
    raise exception 'User ID is required';
  end if;
  if p_credits is null or p_credits < 1 or p_credits > 5 then
    raise exception 'Invalid credit amount';
  end if;

  update public.trine_ai_credit_usage
  set credits_used = greatest(credits_used - p_credits, 0),
      updated_at = now()
  where user_id = _user_id and month_start = v_month_start;
end;
$function$;

revoke all on function public.refund_trine_ai_credits(uuid, integer) from public, anon, authenticated;
grant execute on function public.refund_trine_ai_credits(uuid, integer) to service_role;

revoke all on function public.get_trine_ai_runtime_config() from public, anon, authenticated;
grant execute on function public.get_trine_ai_runtime_config() to service_role;
