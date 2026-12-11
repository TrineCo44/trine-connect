CREATE INDEX IF NOT EXISTS contest_submissions_freelancer_idx ON public.contest_submissions(freelancer_id);
CREATE INDEX IF NOT EXISTS design_contests_winner_submission_idx ON public.design_contests(winner_submission_id);
CREATE INDEX IF NOT EXISTS gig_orders_gig_idx ON public.gig_orders(gig_id);

DROP POLICY IF EXISTS "Active gigs are public" ON public.freelancer_gigs;
CREATE POLICY "Active gigs are public" ON public.freelancer_gigs
  FOR SELECT TO anon, authenticated
  USING ((is_active OR (select auth.uid()) = freelancer_id OR (select public.has_role((select auth.uid()), 'admin'))));

DROP POLICY IF EXISTS "Freelancers manage own gigs" ON public.freelancer_gigs;
CREATE POLICY "Freelancers manage own gigs" ON public.freelancer_gigs
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = freelancer_id
    AND (select public.has_role((select auth.uid()), 'freelancer'))
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = (select auth.uid())), false)
  );

DROP POLICY IF EXISTS "Freelancers update own gigs" ON public.freelancer_gigs;
CREATE POLICY "Freelancers update own gigs" ON public.freelancer_gigs
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = freelancer_id)
  WITH CHECK (
    (select auth.uid()) = freelancer_id
    AND (select public.has_role((select auth.uid()), 'freelancer'))
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = (select auth.uid())), false)
  );

DROP POLICY IF EXISTS "Freelancers delete own gigs" ON public.freelancer_gigs;
CREATE POLICY "Freelancers delete own gigs" ON public.freelancer_gigs
  FOR DELETE TO authenticated
  USING (
    (select auth.uid()) = freelancer_id
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = (select auth.uid())), false)
  );

DROP POLICY IF EXISTS "Order parties can view gig orders" ON public.gig_orders;
CREATE POLICY "Order parties can view gig orders" ON public.gig_orders
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = client_id
    OR (select auth.uid()) = freelancer_id
    OR (select public.has_role((select auth.uid()), 'admin'))
  );

DROP POLICY IF EXISTS "Open contests are public" ON public.design_contests;
CREATE POLICY "Open contests are public" ON public.design_contests
  FOR SELECT TO anon, authenticated
  USING (
    status = 'open'
    OR (select auth.uid()) = client_id
    OR (select public.has_role((select auth.uid()), 'admin'))
  );

DROP POLICY IF EXISTS "Contest client and submitter can view entries" ON public.contest_submissions;
CREATE POLICY "Contest client and submitter can view entries" ON public.contest_submissions
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = freelancer_id
    OR EXISTS (SELECT 1 FROM public.design_contests c WHERE c.id = contest_id AND c.client_id = (select auth.uid()))
    OR (select public.has_role((select auth.uid()), 'admin'))
  );
