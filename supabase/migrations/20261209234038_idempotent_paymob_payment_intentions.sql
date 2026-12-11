ALTER TABLE public.paymob_topups
  ADD COLUMN IF NOT EXISTS idempotency_key uuid,
  ADD COLUMN IF NOT EXISTS client_secret text;

CREATE UNIQUE INDEX IF NOT EXISTS paymob_topups_user_idempotency_key_uidx
  ON public.paymob_topups (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

REVOKE SELECT ON public.paymob_topups FROM authenticated;
GRANT SELECT (
  id, user_id, merchant_order_id, paymob_intention_id,
  amount_usd, amount_egp_piasters, status, paymob_transaction_id,
  created_at, paid_at
) ON public.paymob_topups TO authenticated;
