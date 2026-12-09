
-- ============================================================
-- ENUMS
-- ============================================================
CREATE TYPE public.app_role AS ENUM ('admin', 'client', 'freelancer');
CREATE TYPE public.currency_code AS ENUM ('EGP', 'USD', 'AED', 'SAR', 'KES', 'NGN');
CREATE TYPE public.job_status AS ENUM ('open', 'in_progress', 'completed', 'closed', 'cancelled');
CREATE TYPE public.budget_type AS ENUM ('fixed', 'hourly');
CREATE TYPE public.proposal_status AS ENUM ('pending', 'shortlisted', 'accepted', 'declined', 'withdrawn');
CREATE TYPE public.contract_status AS ENUM ('active', 'completed', 'cancelled', 'disputed');
CREATE TYPE public.milestone_status AS ENUM ('pending', 'funded', 'submitted', 'approved', 'released', 'disputed', 'refunded');
CREATE TYPE public.transaction_kind AS ENUM ('escrow_fund', 'escrow_release', 'escrow_refund', 'commission_client', 'commission_freelancer', 'payout', 'deposit');
CREATE TYPE public.dispute_status AS ENUM ('open', 'resolved_release', 'resolved_refund', 'resolved_split');
CREATE TYPE public.verification_status AS ENUM ('unverified', 'pending', 'verified', 'rejected');

-- ============================================================
-- PROFILES (one per auth user)
-- ============================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  headline TEXT,
  country TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  verification verification_status NOT NULL DEFAULT 'unverified',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles are readable by everyone" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users insert their own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update their own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ============================================================
-- USER ROLES
-- ============================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

CREATE POLICY "Admins can manage all roles" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can add their own client/freelancer role" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND role IN ('client', 'freelancer'));

-- ============================================================
-- FREELANCER PROFILES
-- ============================================================
CREATE TABLE public.freelancer_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  bio TEXT,
  skills TEXT[] NOT NULL DEFAULT '{}',
  hourly_rate NUMERIC(10,2),
  hourly_rate_currency currency_code NOT NULL DEFAULT 'EGP',
  portfolio_urls TEXT[] NOT NULL DEFAULT '{}',
  years_experience INT,
  languages TEXT[] NOT NULL DEFAULT '{}',
  rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0,
  rating_count INT NOT NULL DEFAULT 0,
  completed_contracts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.freelancer_profiles TO anon;
GRANT SELECT, INSERT, UPDATE ON public.freelancer_profiles TO authenticated;
GRANT ALL ON public.freelancer_profiles TO service_role;
ALTER TABLE public.freelancer_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Freelancer profiles are public" ON public.freelancer_profiles FOR SELECT USING (true);
CREATE POLICY "Freelancers manage their own profile" ON public.freelancer_profiles FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- JOBS
-- ============================================================
CREATE TABLE public.jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  skills_required TEXT[] NOT NULL DEFAULT '{}',
  budget_type budget_type NOT NULL DEFAULT 'fixed',
  budget_min NUMERIC(12,2),
  budget_max NUMERIC(12,2),
  currency currency_code NOT NULL DEFAULT 'EGP',
  deadline DATE,
  status job_status NOT NULL DEFAULT 'open',
  proposal_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX jobs_status_idx ON public.jobs(status, created_at DESC);
CREATE INDEX jobs_client_idx ON public.jobs(client_id);
CREATE INDEX jobs_category_idx ON public.jobs(category);
GRANT SELECT ON public.jobs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.jobs TO authenticated;
GRANT ALL ON public.jobs TO service_role;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Open jobs are public" ON public.jobs FOR SELECT USING (status IN ('open','in_progress','completed'));
CREATE POLICY "Client sees own jobs any status" ON public.jobs FOR SELECT TO authenticated USING (auth.uid() = client_id);
CREATE POLICY "Admins see all jobs" ON public.jobs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clients create jobs" ON public.jobs FOR INSERT TO authenticated WITH CHECK (auth.uid() = client_id);
CREATE POLICY "Clients update own jobs" ON public.jobs FOR UPDATE TO authenticated USING (auth.uid() = client_id) WITH CHECK (auth.uid() = client_id);
CREATE POLICY "Clients delete own jobs" ON public.jobs FOR DELETE TO authenticated USING (auth.uid() = client_id);

-- ============================================================
-- PROPOSALS
-- ============================================================
CREATE TABLE public.proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  freelancer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cover_letter TEXT NOT NULL,
  bid_amount NUMERIC(12,2) NOT NULL,
  currency currency_code NOT NULL DEFAULT 'EGP',
  delivery_days INT NOT NULL,
  status proposal_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, freelancer_id)
);
CREATE INDEX proposals_job_idx ON public.proposals(job_id);
CREATE INDEX proposals_freelancer_idx ON public.proposals(freelancer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proposals TO authenticated;
GRANT ALL ON public.proposals TO service_role;
ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Freelancer sees own proposals" ON public.proposals FOR SELECT TO authenticated USING (auth.uid() = freelancer_id);
CREATE POLICY "Client sees proposals on own jobs" ON public.proposals FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.jobs j WHERE j.id = job_id AND j.client_id = auth.uid()));
CREATE POLICY "Admin sees all proposals" ON public.proposals FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Freelancer submits own proposal" ON public.proposals FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = freelancer_id AND public.has_role(auth.uid(), 'freelancer'));
CREATE POLICY "Freelancer updates own pending proposal" ON public.proposals FOR UPDATE TO authenticated
  USING (auth.uid() = freelancer_id) WITH CHECK (auth.uid() = freelancer_id);
CREATE POLICY "Client updates status on own job proposals" ON public.proposals FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.jobs j WHERE j.id = job_id AND j.client_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.jobs j WHERE j.id = job_id AND j.client_id = auth.uid()));

-- Increment/decrement proposal_count on jobs
CREATE OR REPLACE FUNCTION public.bump_proposal_count() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN UPDATE public.jobs SET proposal_count = proposal_count + 1 WHERE id = NEW.job_id;
  ELSIF TG_OP = 'DELETE' THEN UPDATE public.jobs SET proposal_count = GREATEST(proposal_count - 1, 0) WHERE id = OLD.job_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;
CREATE TRIGGER trg_proposal_count AFTER INSERT OR DELETE ON public.proposals
  FOR EACH ROW EXECUTE FUNCTION public.bump_proposal_count();

-- ============================================================
-- CONTRACTS + MILESTONES
-- ============================================================
CREATE TABLE public.contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE RESTRICT,
  proposal_id UUID REFERENCES public.proposals(id) ON DELETE SET NULL,
  client_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  freelancer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  total_amount NUMERIC(12,2) NOT NULL,
  currency currency_code NOT NULL DEFAULT 'EGP',
  status contract_status NOT NULL DEFAULT 'active',
  terms TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX contracts_client_idx ON public.contracts(client_id);
CREATE INDEX contracts_freelancer_idx ON public.contracts(freelancer_id);
GRANT SELECT, INSERT, UPDATE ON public.contracts TO authenticated;
GRANT ALL ON public.contracts TO service_role;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Contract parties can see contract" ON public.contracts FOR SELECT TO authenticated
  USING (auth.uid() IN (client_id, freelancer_id) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Clients create contracts on own jobs" ON public.contracts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = client_id);
CREATE POLICY "Parties update contract" ON public.contracts FOR UPDATE TO authenticated
  USING (auth.uid() IN (client_id, freelancer_id)) WITH CHECK (auth.uid() IN (client_id, freelancer_id));

CREATE TABLE public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  amount NUMERIC(12,2) NOT NULL,
  currency currency_code NOT NULL DEFAULT 'EGP',
  due_date DATE,
  position INT NOT NULL DEFAULT 0,
  status milestone_status NOT NULL DEFAULT 'pending',
  submission_note TEXT,
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX milestones_contract_idx ON public.milestones(contract_id, position);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.milestones TO authenticated;
GRANT ALL ON public.milestones TO service_role;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Contract parties see milestones" ON public.milestones FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id
    AND (auth.uid() IN (c.client_id, c.freelancer_id) OR public.has_role(auth.uid(), 'admin'))));
CREATE POLICY "Client manages milestones" ON public.milestones FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND c.client_id = auth.uid()));
CREATE POLICY "Parties update milestones" ON public.milestones FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND auth.uid() IN (c.client_id, c.freelancer_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND auth.uid() IN (c.client_id, c.freelancer_id)));
CREATE POLICY "Client deletes pending milestone" ON public.milestones FOR DELETE TO authenticated
  USING (status = 'pending' AND EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND c.client_id = auth.uid()));

-- ============================================================
-- WALLETS + TRANSACTIONS
-- ============================================================
CREATE TABLE public.wallets (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  currency currency_code NOT NULL,
  available NUMERIC(14,2) NOT NULL DEFAULT 0,
  in_escrow NUMERIC(14,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, currency)
);
GRANT SELECT ON public.wallets TO authenticated;
GRANT ALL ON public.wallets TO service_role;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own wallet" ON public.wallets FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admin sees all wallets" ON public.wallets FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  milestone_id UUID REFERENCES public.milestones(id) ON DELETE SET NULL,
  kind transaction_kind NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency currency_code NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX transactions_user_idx ON public.transactions(user_id, created_at DESC);
CREATE INDEX transactions_milestone_idx ON public.transactions(milestone_id);
GRANT SELECT ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see own transactions" ON public.transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admin sees all transactions" ON public.transactions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ============================================================
-- MESSAGES
-- ============================================================
CREATE TABLE public.message_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  client_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  freelancer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, client_id, freelancer_id)
);
CREATE INDEX threads_client_idx ON public.message_threads(client_id, last_message_at DESC);
CREATE INDEX threads_freelancer_idx ON public.message_threads(freelancer_id, last_message_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.message_threads TO authenticated;
GRANT ALL ON public.message_threads TO service_role;
ALTER TABLE public.message_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Parties see own thread" ON public.message_threads FOR SELECT TO authenticated
  USING (auth.uid() IN (client_id, freelancer_id));
CREATE POLICY "Party creates thread" ON public.message_threads FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IN (client_id, freelancer_id));
CREATE POLICY "Party updates thread" ON public.message_threads FOR UPDATE TO authenticated
  USING (auth.uid() IN (client_id, freelancer_id)) WITH CHECK (auth.uid() IN (client_id, freelancer_id));

CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES public.message_threads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX messages_thread_idx ON public.messages(thread_id, created_at);
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Thread parties see messages" ON public.messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.message_threads t WHERE t.id = thread_id
    AND auth.uid() IN (t.client_id, t.freelancer_id)));
CREATE POLICY "Thread parties send messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND EXISTS (SELECT 1 FROM public.message_threads t
    WHERE t.id = thread_id AND auth.uid() IN (t.client_id, t.freelancer_id)));

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.message_threads;

-- ============================================================
-- REVIEWS
-- ============================================================
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (contract_id, reviewer_id)
);
CREATE INDEX reviews_reviewee_idx ON public.reviews(reviewee_id);
GRANT SELECT ON public.reviews TO anon;
GRANT SELECT, INSERT ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Reviews are public" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Contract party leaves review" ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reviewer_id AND EXISTS (
    SELECT 1 FROM public.contracts c WHERE c.id = contract_id
      AND auth.uid() IN (c.client_id, c.freelancer_id)
      AND c.status = 'completed'
  ));

-- ============================================================
-- DISPUTES
-- ============================================================
CREATE TABLE public.disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID NOT NULL REFERENCES public.milestones(id) ON DELETE CASCADE,
  opened_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status dispute_status NOT NULL DEFAULT 'open',
  resolution_note TEXT,
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
GRANT SELECT, INSERT, UPDATE ON public.disputes TO authenticated;
GRANT ALL ON public.disputes TO service_role;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Parties see disputes on their milestones" ON public.disputes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.milestones m JOIN public.contracts c ON c.id = m.contract_id
    WHERE m.id = milestone_id AND auth.uid() IN (c.client_id, c.freelancer_id))
    OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Parties open disputes" ON public.disputes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = opened_by AND EXISTS (SELECT 1 FROM public.milestones m JOIN public.contracts c ON c.id = m.contract_id
    WHERE m.id = milestone_id AND auth.uid() IN (c.client_id, c.freelancer_id)));
CREATE POLICY "Admins resolve disputes" ON public.disputes FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============================================================
-- updated_at trigger
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER t_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER t_freelancer_updated BEFORE UPDATE ON public.freelancer_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER t_jobs_updated BEFORE UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER t_proposals_updated BEFORE UPDATE ON public.proposals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER t_contracts_updated BEFORE UPDATE ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER t_milestones_updated BEFORE UPDATE ON public.milestones FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- Auto-create profile on signup
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url, language)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url',
    COALESCE(NEW.raw_user_meta_data->>'language', 'en')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
