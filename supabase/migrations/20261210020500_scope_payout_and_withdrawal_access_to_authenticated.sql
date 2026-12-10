ALTER POLICY "Admins can view payout methods" ON public.payout_methods TO authenticated;
ALTER POLICY "Users manage own payout methods" ON public.payout_methods TO authenticated;
ALTER POLICY "Admins view all withdrawals" ON public.withdrawal_requests TO authenticated;
ALTER POLICY "Users view own withdrawals" ON public.withdrawal_requests TO authenticated;
REVOKE ALL ON TABLE public.payout_methods FROM anon;
REVOKE ALL ON TABLE public.withdrawal_requests FROM anon;
