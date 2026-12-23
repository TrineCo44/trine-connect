REVOKE SELECT ON TABLE public.portfolio_items FROM anon;
DROP POLICY IF EXISTS "Portfolio items are public" ON public.portfolio_items;
CREATE POLICY "Signed-in users can read portfolio items"
  ON public.portfolio_items
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT ON TABLE public.freelancer_profiles FROM anon;
DROP POLICY IF EXISTS "Freelancer profiles are public" ON public.freelancer_profiles;
CREATE POLICY "Signed-in users can read freelancer profiles"
  ON public.freelancer_profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT ON TABLE public.profiles FROM anon;
REVOKE SELECT (id, display_name, avatar_url, headline, country, language, verification, id_verified, trust_score, created_at, updated_at)
  ON TABLE public.profiles FROM anon;
DROP POLICY IF EXISTS "Profiles are readable by everyone" ON public.profiles;
CREATE POLICY "Signed-in users can read profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);