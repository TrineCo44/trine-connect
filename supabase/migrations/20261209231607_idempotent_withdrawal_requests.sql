ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS idempotency_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS withdrawal_requests_user_idempotency_key_uidx
  ON public.withdrawal_requests (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

DROP FUNCTION IF EXISTS public.request_withdrawal(numeric, uuid);

CREATE OR REPLACE FUNCTION public.request_withdrawal(
  _amount numeric,
  _payout_method_id uuid,
  _idempotency_key uuid
)
RETURNS TABLE (
  withdrawal_id uuid,
  withdrawal_reference text,
  requested_amount numeric,
  fee numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _method public.payout_methods%ROWTYPE;
  _profile_verified boolean;
  _account_frozen boolean;
  _request public.withdrawal_requests%ROWTYPE;
  _reference text;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required';
  END IF;

  IF _idempotency_key IS NULL THEN
    RAISE EXCEPTION 'A withdrawal request key is required';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(_user_id::text || ':' || _idempotency_key::text, 0)
  );

  SELECT * INTO _request
    FROM public.withdrawal_requests wr
   WHERE wr.user_id = _user_id
     AND wr.idempotency_key = _idempotency_key;

  IF FOUND THEN
    RETURN QUERY
    SELECT _request.id, _request.reference, _request.amount, _request.fee_amount;
    RETURN;
  END IF;

  IF _amount IS NULL OR _amount <> round(_amount, 2) OR _amount < 25 OR _amount > 500 THEN
    RAISE EXCEPTION 'Withdrawal amount must be between $25 and $500 with at most two decimal places';
  END IF;

  SELECT p.id_verified, p.account_frozen
    INTO _profile_verified, _account_frozen
    FROM public.profiles p
   WHERE p.id = _user_id;

  IF COALESCE(_profile_verified, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Identity verification is required before withdrawal';
  END IF;

  IF COALESCE(_account_frozen, false) IS TRUE THEN
    RAISE EXCEPTION 'This account is restricted from withdrawals';
  END IF;

  SELECT * INTO _method
    FROM public.payout_methods pm
   WHERE pm.id = _payout_method_id
     AND pm.user_id = _user_id
   FOR SHARE;

  IF NOT FOUND OR _method.account_identifier IS NULL OR btrim(_method.account_identifier) = '' THEN
    RAISE EXCEPTION 'Saved payout method not found';
  END IF;

  IF _method.method_type::text = 'card' THEN
    RAISE EXCEPTION 'Card withdrawals are unavailable until secure gateway tokenization is connected';
  END IF;

  IF _method.method_type::text = 'paypal' AND upper(COALESCE(_method.country, '')) = 'EG' THEN
    RAISE EXCEPTION 'PayPal cannot receive withdrawals for Egyptian accounts';
  END IF;

  UPDATE public.wallets
     SET available = available - _amount, updated_at = now()
   WHERE user_id = _user_id
     AND currency::text = 'USD'
     AND available >= _amount;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient USD wallet balance';
  END IF;

  _reference := 'WD-' || upper(replace(gen_random_uuid()::text, '-', ''));

  INSERT INTO public.withdrawal_requests (
    user_id, amount, currency, method_type, account_identifier,
    holder_name, bank_name, reference, idempotency_key
  )
  VALUES (
    _user_id, _amount, 'USD', _method.method_type, _method.account_identifier,
    _method.holder_name, _method.bank_name, _reference, _idempotency_key
  )
  RETURNING * INTO _request;

  INSERT INTO public.transactions (
    user_id, kind, amount, currency, payment_method, reference, note
  )
  VALUES (
    _user_id, 'payout', _amount, 'USD', _method.method_type::text,
    _reference, 'Withdrawal requested ' || _reference
  );

  RETURN QUERY
  SELECT _request.id, _reference, _request.amount, _request.fee_amount;
END;
$function$;

REVOKE ALL ON FUNCTION public.request_withdrawal(numeric, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_withdrawal(numeric, uuid, uuid) TO authenticated;
