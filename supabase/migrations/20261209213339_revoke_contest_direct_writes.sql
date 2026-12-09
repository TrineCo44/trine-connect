REVOKE ALL ON public.design_contests FROM anon, authenticated;
GRANT SELECT ON public.design_contests TO anon, authenticated;
REVOKE ALL ON public.contest_submissions FROM anon, authenticated;
GRANT SELECT ON public.contest_submissions TO authenticated;