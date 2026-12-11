CREATE TABLE public.paymob_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  merchant_order_id text NOT NULL UNIQUE,
  paymob_intention_id text UNIQUE,
  amount_usd numeric(14,2) NOT NULL CHECK (amount_usd > 0),
  amount_egp_piasters integer NOT NULL CHECK (amount_egp_piasters > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  paymob_transaction_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX paymob_topups_user_idx ON public.paymob_topups(user_id, created_at DESC);
GRANT SELECT ON public.paymob_topups TO authenticated;
GRANT ALL ON public.paymob_topups TO service_role;
ALTER TABLE public.paymob_topups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own Paymob top-ups" ON public.paymob_topups
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.complete_paymob_topup(
  _merchant_order_id text,
  _transaction_id text,
  _amount_egp_piasters integer,
  _currency text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  topup public.paymob_topups%ROWTYPE;
BEGIN
  SELECT * INTO topup
  FROM public.paymob_topups
  WHERE merchant_order_id = _merchant_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown top-up reference';
  END IF;

  IF topup.status = 'paid' THEN
    IF topup.paymob_transaction_id = _transaction_id THEN
      RETURN false;
    END IF;
    RAISE EXCEPTION 'Top-up was already completed by another transaction';
  END IF;

  IF _currency <> 'EGP' OR _amount_egp_piasters <> topup.amount_egp_piasters THEN
    RAISE EXCEPTION 'Paymob amount or currency does not match the pending top-up';
  END IF;

  INSERT INTO public.wallets (user_id, currency, available, in_escrow)
  VALUES (topup.user_id, 'USD', topup.amount_usd, 0)
  ON CONFLICT (user_id, currency)
  DO UPDATE SET
    available = public.wallets.available + EXCLUDED.available,
    updated_at = now();

  INSERT INTO public.transactions (user_id, kind, amount, currency, note)
  VALUES (
    topup.user_id,
    'deposit',
    topup.amount_usd,
    'USD',
    format('Paymob top-up %s (%s EGP)', _transaction_id, to_char(_amount_egp_piasters / 100.0, 'FM999999990.00'))
  );

  UPDATE public.paymob_topups
  SET status = 'paid',
      paymob_transaction_id = _transaction_id,
      paid_at = now()
  WHERE id = topup.id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_paymob_topup(text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paymob_topup(text, text, integer, text) TO service_role;
