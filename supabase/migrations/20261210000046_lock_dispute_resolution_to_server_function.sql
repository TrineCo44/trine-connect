DROP POLICY IF EXISTS "Admins resolve disputes" ON public.disputes;
REVOKE ALL ON TABLE public.disputes FROM anon, authenticated;
GRANT SELECT ON TABLE public.disputes TO authenticated;
