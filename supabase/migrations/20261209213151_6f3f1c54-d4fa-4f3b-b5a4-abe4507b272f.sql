
-- 1. Extend profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS trust_score INT NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS wallet_number TEXT,
  ADD COLUMN IF NOT EXISTS id_verified BOOLEAN NOT NULL DEFAULT false;

-- 2. Enums
DO $$ BEGIN
  CREATE TYPE public.pjob_status AS ENUM ('open','in_progress','completed','disputed','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.pmilestone_stage AS ENUM ('pending','funded','delivered','approved','released');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.ptx_direction AS ENUM ('deposit','payout');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. payment_jobs
CREATE TABLE IF NOT EXISTS public.payment_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  freelancer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'EGP',
  status public.pjob_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_jobs TO authenticated;
GRANT ALL ON public.payment_jobs TO service_role;
ALTER TABLE public.payment_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pjob_read_parties_or_admin" ON public.payment_jobs FOR SELECT TO authenticated
  USING (auth.uid() = client_id OR auth.uid() = freelancer_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "pjob_client_insert" ON public.payment_jobs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = client_id);
CREATE POLICY "pjob_parties_update" ON public.payment_jobs FOR UPDATE TO authenticated
  USING (auth.uid() = client_id OR auth.uid() = freelancer_id OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (auth.uid() = client_id OR auth.uid() = freelancer_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "pjob_admin_delete" ON public.payment_jobs FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER pjob_updated_at BEFORE UPDATE ON public.payment_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. payment_milestones
CREATE TABLE IF NOT EXISTS public.payment_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.payment_jobs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  stage public.pmilestone_stage NOT NULL DEFAULT 'pending',
  due_date DATE,
  funded_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  dispute_flag BOOLEAN NOT NULL DEFAULT false,
  dispute_reason TEXT,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_milestones TO authenticated;
GRANT ALL ON public.payment_milestones TO service_role;
ALTER TABLE public.payment_milestones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pms_read_parties_or_admin" ON public.payment_milestones FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.payment_jobs j WHERE j.id = job_id
    AND (auth.uid() = j.client_id OR auth.uid() = j.freelancer_id OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY "pms_parties_write" ON public.payment_milestones FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.payment_jobs j WHERE j.id = job_id
    AND (auth.uid() = j.client_id OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY "pms_parties_update" ON public.payment_milestones FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.payment_jobs j WHERE j.id = job_id
    AND (auth.uid() = j.client_id OR auth.uid() = j.freelancer_id OR public.has_role(auth.uid(),'admin'))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.payment_jobs j WHERE j.id = job_id
    AND (auth.uid() = j.client_id OR auth.uid() = j.freelancer_id OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY "pms_admin_delete" ON public.payment_milestones FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

CREATE TRIGGER pms_updated_at BEFORE UPDATE ON public.payment_milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. payment_transactions (admin-written only)
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID NOT NULL REFERENCES public.payment_milestones(id) ON DELETE CASCADE,
  direction public.ptx_direction NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EGP',
  kind TEXT NOT NULL DEFAULT 'principal', -- 'principal' | 'commission'
  wallet_reference TEXT,
  confirmed_by UUID REFERENCES auth.users(id),
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payment_transactions TO authenticated;
GRANT ALL ON public.payment_transactions TO service_role;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ptx_read_parties_or_admin" ON public.payment_transactions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR EXISTS (
    SELECT 1 FROM public.payment_milestones m
    JOIN public.payment_jobs j ON j.id = m.job_id
    WHERE m.id = milestone_id
      AND (auth.uid() = j.client_id OR auth.uid() = j.freelancer_id)
  ));
-- All writes go through server functions using service role; no anon/authenticated write policy.

-- 6. Trust score helper
CREATE OR REPLACE FUNCTION public.adjust_trust_score(_user_id UUID, _delta INT)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles
    SET trust_score = GREATEST(0, LEAST(100, trust_score + _delta))
    WHERE id = _user_id;
$$;

-- 7. Indexes
CREATE INDEX IF NOT EXISTS pjob_client_idx ON public.payment_jobs(client_id);
CREATE INDEX IF NOT EXISTS pjob_freelancer_idx ON public.payment_jobs(freelancer_id);
CREATE INDEX IF NOT EXISTS pms_job_idx ON public.payment_milestones(job_id);
CREATE INDEX IF NOT EXISTS pms_stage_idx ON public.payment_milestones(stage);
CREATE INDEX IF NOT EXISTS ptx_ms_idx ON public.payment_transactions(milestone_id);
