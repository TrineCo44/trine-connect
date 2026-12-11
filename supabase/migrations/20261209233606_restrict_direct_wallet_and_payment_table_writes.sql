REVOKE INSERT, UPDATE, DELETE ON public.wallets FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.paymob_topups FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.withdrawal_requests FROM anon, authenticated;
GRANT SELECT ON public.wallets, public.transactions, public.paymob_topups, public.withdrawal_requests TO authenticated;
