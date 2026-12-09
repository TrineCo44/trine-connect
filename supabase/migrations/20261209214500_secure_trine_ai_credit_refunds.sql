CREATE OR REPLACE FUNCTION public.refund_trine_ai_credits_for_user(
  p_user_id uuid,
  p_credits integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service_role is required';
  END IF;

  IF p_user_id IS NULL OR p_credits IS NULL OR p_credits < 1 OR p_credits > 5 THEN
    RAISE EXCEPTION 'Invalid credit refund request';
  END IF;

  UPDATE public.trine_ai_credit_usage
  SET credits_used = GREATEST(0, credits_used - p_credits)
  WHERE user_id = p_user_id
    AND month_start = date_trunc('month', now())::date;
END;
$$;

REVOKE ALL ON FUNCTION public.refund_trine_ai_credits(integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.refund_trine_ai_credits_for_user(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_trine_ai_credits_for_user(uuid, integer) TO service_role;

REVOKE ALL ON FUNCTION public.sync_freelancer_completed_contracts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_freelancer_completed_contracts() TO postgres, service_role;
