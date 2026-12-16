REVOKE INSERT, UPDATE, DELETE ON public.freelancer_profiles FROM anon, authenticated;
GRANT INSERT (user_id) ON public.freelancer_profiles TO authenticated;
GRANT UPDATE (user_id, bio, skills, hourly_rate, hourly_rate_currency, portfolio_urls, years_experience, languages)
  ON public.freelancer_profiles TO authenticated;
REVOKE INSERT, DELETE ON public.proposals FROM anon, authenticated;
GRANT INSERT (job_id, freelancer_id, cover_letter, bid_amount, currency, delivery_days)
  ON public.proposals TO authenticated;
REVOKE UPDATE, DELETE ON public.reviews FROM anon, authenticated;
