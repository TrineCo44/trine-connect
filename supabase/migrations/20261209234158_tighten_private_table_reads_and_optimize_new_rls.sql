REVOKE SELECT ON public.wallets FROM anon;
REVOKE SELECT ON public.transactions FROM anon;
REVOKE SELECT ON public.paymob_topups FROM anon;
REVOKE SELECT ON public.withdrawal_requests FROM anon;
REVOKE SELECT ON public.payout_methods FROM anon;

DROP POLICY IF EXISTS "Users view their contract invoices" ON public.contract_invoices;
CREATE POLICY "Users view their contract invoices"
  ON public.contract_invoices
  FOR SELECT TO authenticated
  USING (
    client_id = (SELECT auth.uid())
    OR freelancer_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );

DROP POLICY IF EXISTS "Clients update pending milestone details" ON public.milestones;
CREATE POLICY "Clients update pending milestone details"
  ON public.milestones
  FOR UPDATE TO authenticated
  USING (
    status = 'pending'::public.milestone_status
    AND EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = milestones.contract_id AND c.client_id = (SELECT auth.uid()))
  )
  WITH CHECK (
    status = 'pending'::public.milestone_status
    AND EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = milestones.contract_id AND c.client_id = (SELECT auth.uid()))
  );
