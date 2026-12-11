-- Enforce the single USD withdrawal policy at the database boundary.
-- Authenticated users must submit requests through the server function, which
-- checks verification and balance before writing with the server-only client.

DROP POLICY IF EXISTS "Users create own withdrawals" ON public.withdrawal_requests;

CREATE OR REPLACE FUNCTION public.enforce_withdrawal_policy()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  identity_is_verified boolean;
BEGIN
  SELECT p.id_verified
    INTO identity_is_verified
    FROM public.profiles AS p
   WHERE p.id = NEW.user_id;

  IF COALESCE(identity_is_verified, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Identity verification is required before withdrawal'
      USING ERRCODE = 'check_violation';
  END IF;

  IF upper(NEW.currency) <> 'USD' THEN
    RAISE EXCEPTION 'Withdrawals are currently available in USD only'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.amount < 25 OR NEW.amount > 500 THEN
    RAISE EXCEPTION 'Withdrawal amount must be between $25 and $500'
      USING ERRCODE = 'check_violation';
  END IF;

  -- One processing fee, regardless of the selected payout method.
  NEW.currency := 'USD';
  NEW.fee_amount := round(NEW.amount * 0.05, 2);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_withdrawal_policy ON public.withdrawal_requests;

CREATE TRIGGER trg_enforce_withdrawal_policy
BEFORE INSERT ON public.withdrawal_requests
FOR EACH ROW
EXECUTE FUNCTION public.enforce_withdrawal_policy();
