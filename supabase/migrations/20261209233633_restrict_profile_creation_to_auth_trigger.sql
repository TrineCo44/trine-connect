DROP POLICY IF EXISTS "Users insert their own profile" ON public.profiles;
REVOKE INSERT ON public.profiles FROM anon, authenticated;
