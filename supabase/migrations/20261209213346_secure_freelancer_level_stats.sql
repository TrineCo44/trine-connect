-- Prevent self-service writes to metrics used for earned freelancer levels.
-- Authenticated users may edit profile content, but only trusted database triggers
-- and server-side operations may change ratings, review counts or completed contracts.
REVOKE INSERT, UPDATE ON public.freelancer_profiles FROM authenticated;
GRANT INSERT (user_id, bio, skills, hourly_rate, hourly_rate_currency, portfolio_urls, years_experience, languages)
  ON public.freelancer_profiles TO authenticated;
GRANT UPDATE (user_id, bio, skills, hourly_rate, hourly_rate_currency, portfolio_urls, years_experience, languages)
  ON public.freelancer_profiles TO authenticated;

-- Profiles are created by the trusted auth.users trigger. Prevent users from
-- inserting a replacement profile with forged trust, verification or rating fields.
REVOKE INSERT ON public.profiles FROM authenticated;
