REVOKE INSERT, DELETE ON public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.job_invitations FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.payout_methods FROM anon;
