-- 1. profiles: hide wallet_number from anon/authenticated via column-level grants
REVOKE SELECT, UPDATE ON public.profiles FROM anon;
REVOKE SELECT, UPDATE ON public.profiles FROM authenticated;

GRANT SELECT (id, display_name, avatar_url, headline, country, language, verification, id_verified, trust_score, created_at, updated_at)
  ON public.profiles TO anon;
GRANT SELECT (id, display_name, avatar_url, headline, country, language, verification, id_verified, trust_score, referral_code, created_at, updated_at)
  ON public.profiles TO authenticated;
GRANT UPDATE (display_name, avatar_url, headline, country, language) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- 2. reviews: narrow public exposure
DROP POLICY IF EXISTS "Reviews are public" ON public.reviews;
CREATE POLICY "Reviews of public freelancers are readable by anyone" ON public.reviews
  FOR SELECT TO anon
  USING (EXISTS (SELECT 1 FROM public.freelancer_profiles fp WHERE fp.user_id = reviews.reviewee_id));
CREATE POLICY "Signed-in users read freelancer or own reviews" ON public.reviews
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.freelancer_profiles fp WHERE fp.user_id = reviews.reviewee_id)
    OR auth.uid() = reviewer_id
    OR auth.uid() = reviewee_id
  );

-- 3. user_roles: no self-service role assignment
DROP POLICY IF EXISTS "Users can add their own client/freelancer role" ON public.user_roles;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated;
GRANT ALL ON public.user_roles TO service_role;

-- 4. payment_transactions: writes are server-only
REVOKE INSERT, UPDATE, DELETE ON public.payment_transactions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.payment_transactions FROM authenticated;
REVOKE SELECT ON public.payment_transactions FROM anon;
GRANT ALL ON public.payment_transactions TO service_role;

-- 5. has_role stays SECURITY DEFINER (RLS policies need it) but only allows self-checks
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND _user_id IS DISTINCT FROM auth.uid()
     AND current_user NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'has_role may only be used to check your own roles';
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _user_id AND ur.role = _role
  );
END;
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;