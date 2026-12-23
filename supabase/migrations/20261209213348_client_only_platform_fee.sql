-- TRINE client-only platform fee policy.
-- Clients pay the 5% platform fee at funding; freelancers receive 100% of the agreed work/prize amount.
-- Existing automatic milestone release and contest winner functions call this function,
-- so they inherit the policy without changing their escrow lifecycle.
CREATE OR REPLACE FUNCTION public.get_freelancer_fee_rate(_user_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 0::numeric
$$;

REVOKE ALL ON FUNCTION public.get_freelancer_fee_rate(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_freelancer_fee_rate(uuid) TO service_role;
