ALTER TABLE public.payment_milestones
  ADD COLUMN IF NOT EXISTS dispute_category text,
  ADD COLUMN IF NOT EXISTS dispute_raised_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dispute_raised_at timestamptz,
  ADD COLUMN IF NOT EXISTS dispute_resolution_note text,
  ADD COLUMN IF NOT EXISTS dispute_resolved_in_favor text,
  ADD COLUMN IF NOT EXISTS dispute_resolved_at timestamptz;

DO $$ BEGIN
  CREATE TYPE public.report_status AS ENUM ('open', 'reviewed', 'dismissed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_job_id uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  reason text NOT NULL,
  note text,
  status public.report_status NOT NULL DEFAULT 'open',
  admin_note text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_target_check CHECK (
    (reported_user_id IS NOT NULL AND reported_job_id IS NULL) OR
    (reported_user_id IS NULL AND reported_job_id IS NOT NULL)
  )
);

GRANT SELECT, INSERT ON public.reports TO authenticated;
GRANT UPDATE ON public.reports TO authenticated;
GRANT ALL ON public.reports TO service_role;

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can file reports" ON public.reports
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "Users can view their own reports" ON public.reports
  FOR SELECT TO authenticated USING (auth.uid() = reporter_id);

CREATE POLICY "Admins can view all reports" ON public.reports
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update reports" ON public.reports
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER reports_updated_at BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS reports_status_idx ON public.reports (status, created_at DESC);