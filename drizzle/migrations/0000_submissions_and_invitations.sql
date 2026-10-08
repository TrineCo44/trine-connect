ALTER TABLE public.milestones ADD COLUMN IF NOT EXISTS revision_count integer NOT NULL DEFAULT 0;

CREATE TABLE public.milestone_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id uuid NOT NULL REFERENCES public.milestones(id) ON DELETE CASCADE,
  freelancer_id uuid NOT NULL,
  round integer NOT NULL DEFAULT 1,
  note text,
  links text[] NOT NULL DEFAULT '{}',
  files jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'submitted',
  client_feedback text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.milestone_submissions TO authenticated;
GRANT ALL ON public.milestone_submissions TO service_role;
ALTER TABLE public.milestone_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Contract parties read submissions" ON public.milestone_submissions FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.milestones m JOIN public.contracts c ON c.id = m.contract_id
  WHERE m.id = milestone_submissions.milestone_id AND (auth.uid() IN (c.client_id, c.freelancer_id) OR public.has_role(auth.uid(),'admin'))));

CREATE TABLE public.job_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL,
  freelancer_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'invite',
  job_id uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text,
  amount numeric,
  currency text NOT NULL DEFAULT 'USD',
  delivery_days integer,
  status text NOT NULL DEFAULT 'pending',
  contract_id uuid REFERENCES public.contracts(id),
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.job_invitations TO authenticated;
GRANT ALL ON public.job_invitations TO service_role;
ALTER TABLE public.job_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Parties read invitations" ON public.job_invitations FOR SELECT TO authenticated
USING (auth.uid() = client_id OR auth.uid() = freelancer_id);
CREATE INDEX ON public.job_invitations (freelancer_id, status);
CREATE INDEX ON public.milestone_submissions (milestone_id);