CREATE OR REPLACE FUNCTION public.complete_paymob_topup(
  _merchant_order_id text,
  _transaction_id text,
  _amount_egp_piasters integer,
  _currency text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  topup public.paymob_topups%ROWTYPE;
BEGIN
  SELECT * INTO topup FROM public.paymob_topups WHERE merchant_order_id = _merchant_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown top-up reference'; END IF;
  IF topup.status = 'paid' THEN
    IF topup.paymob_transaction_id = _transaction_id THEN RETURN false; END IF;
    RAISE EXCEPTION 'Top-up was already completed by another transaction';
  END IF;
  IF _currency <> 'EGP' OR _amount_egp_piasters <> topup.amount_egp_piasters THEN
    RAISE EXCEPTION 'Paymob amount or currency does not match the pending top-up';
  END IF;

  INSERT INTO public.wallets (user_id, currency, available, in_escrow)
  VALUES (topup.user_id, 'USD', topup.amount_usd, 0)
  ON CONFLICT (user_id, currency)
  DO UPDATE SET available = public.wallets.available + EXCLUDED.available, updated_at = now();

  INSERT INTO public.transactions (user_id, kind, amount, currency, note)
  VALUES (topup.user_id, 'deposit', topup.amount_usd, 'USD',
    format('Paymob top-up %s (%s EGP)', _transaction_id, to_char(_amount_egp_piasters / 100.0, 'FM999999990.00')));

  UPDATE public.paymob_topups
  SET status = 'paid', paymob_transaction_id = _transaction_id, client_secret = NULL, paid_at = now()
  WHERE id = topup.id;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.complete_paymob_topup(text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paymob_topup(text, text, integer, text) TO service_role;
