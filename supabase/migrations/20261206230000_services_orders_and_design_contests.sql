-- TRINE services marketplace orders and design contests.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_frozen boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.freelancer_gigs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 5 AND 120),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 20 AND 4000),
  category text NOT NULL,
  packages jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS freelancer_gigs_active_idx ON public.freelancer_gigs (is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS freelancer_gigs_owner_idx ON public.freelancer_gigs (freelancer_id, updated_at DESC);
ALTER TABLE public.freelancer_gigs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.freelancer_gigs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.freelancer_gigs TO authenticated;
GRANT ALL ON public.freelancer_gigs TO service_role;
DROP POLICY IF EXISTS "Active gigs are public" ON public.freelancer_gigs;
CREATE POLICY "Active gigs are public" ON public.freelancer_gigs
  FOR SELECT TO anon, authenticated
  USING (is_active OR auth.uid() = freelancer_id OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Freelancers manage own gigs" ON public.freelancer_gigs;
CREATE POLICY "Freelancers manage own gigs" ON public.freelancer_gigs
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = freelancer_id AND public.has_role(auth.uid(), 'freelancer')
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = auth.uid()), false));
DROP POLICY IF EXISTS "Freelancers update own gigs" ON public.freelancer_gigs;
CREATE POLICY "Freelancers update own gigs" ON public.freelancer_gigs
  FOR UPDATE TO authenticated
  USING (auth.uid() = freelancer_id)
  WITH CHECK (auth.uid() = freelancer_id AND public.has_role(auth.uid(), 'freelancer')
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = auth.uid()), false));
DROP POLICY IF EXISTS "Freelancers delete own gigs" ON public.freelancer_gigs;
CREATE POLICY "Freelancers delete own gigs" ON public.freelancer_gigs
  FOR DELETE TO authenticated
  USING (auth.uid() = freelancer_id
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = auth.uid()), false));

CREATE TABLE IF NOT EXISTS public.gig_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gig_id uuid NOT NULL REFERENCES public.freelancer_gigs(id) ON DELETE RESTRICT,
  client_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  contract_id uuid NOT NULL UNIQUE REFERENCES public.contracts(id) ON DELETE RESTRICT,
  tier text NOT NULL CHECK (tier IN ('basic','standard','premium')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency public.currency_code NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  delivery_days integer NOT NULL CHECK (delivery_days BETWEEN 1 AND 365),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gig_orders_client_idx ON public.gig_orders(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gig_orders_freelancer_idx ON public.gig_orders(freelancer_id, created_at DESC);
ALTER TABLE public.gig_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_orders FROM anon, authenticated;
GRANT SELECT ON public.gig_orders TO authenticated;
GRANT ALL ON public.gig_orders TO service_role;
CREATE POLICY "Order parties can view gig orders" ON public.gig_orders
  FOR SELECT TO authenticated
  USING (auth.uid() = client_id OR auth.uid() = freelancer_id OR public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.design_contests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 5 AND 140),
  brief text NOT NULL CHECK (length(trim(brief)) BETWEEN 30 AND 5000),
  category text NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 100),
  prize_amount numeric(12,2) NOT NULL CHECK (prize_amount BETWEEN 25 AND 500),
  currency public.currency_code NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  deadline timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','awarded','cancelled')),
  winner_submission_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (deadline > created_at)
);
CREATE INDEX IF NOT EXISTS design_contests_open_idx ON public.design_contests(status, deadline ASC);
CREATE INDEX IF NOT EXISTS design_contests_client_idx ON public.design_contests(client_id, created_at DESC);
ALTER TABLE public.design_contests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.design_contests FROM anon, authenticated;
GRANT SELECT ON public.design_contests TO anon, authenticated;
GRANT ALL ON public.design_contests TO service_role;
CREATE POLICY "Open contests are public" ON public.design_contests
  FOR SELECT TO anon, authenticated
  USING (status = 'open' OR auth.uid() = client_id OR public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.contest_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contest_id uuid NOT NULL REFERENCES public.design_contests(id) ON DELETE CASCADE,
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 120),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 10 AND 2000),
  work_url text NOT NULL CHECK (work_url ~* '^https?://'),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','winner','not_selected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contest_id, freelancer_id)
);
CREATE INDEX IF NOT EXISTS contest_submissions_contest_idx ON public.contest_submissions(contest_id, created_at ASC);
ALTER TABLE public.contest_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contest_submissions FROM anon, authenticated;
GRANT SELECT ON public.contest_submissions TO authenticated;
GRANT ALL ON public.contest_submissions TO service_role;
CREATE POLICY "Contest client and submitter can view entries" ON public.contest_submissions
  FOR SELECT TO authenticated
  USING (
    auth.uid() = freelancer_id
    OR EXISTS (SELECT 1 FROM public.design_contests c WHERE c.id = contest_id AND c.client_id = auth.uid())
    OR public.has_role(auth.uid(),'admin')
  );

ALTER TABLE public.design_contests
  ADD CONSTRAINT design_contests_winner_submission_fk
  FOREIGN KEY (winner_submission_id) REFERENCES public.contest_submissions(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.create_gig_order(_client_id uuid, _gig_id uuid, _tier text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.freelancer_gigs%ROWTYPE;
  p jsonb;
  price numeric(12,2);
  days integer;
  package_description text;
  fee numeric(12,2);
  w public.wallets%ROWTYPE;
  j_id uuid;
  c_id uuid;
  m_id uuid;
  o_id uuid;
BEGIN
  IF _tier NOT IN ('basic','standard','premium') THEN RAISE EXCEPTION 'Invalid package tier'; END IF;
  IF NOT public.has_role(_client_id,'client') THEN RAISE EXCEPTION 'Client account required'; END IF;
  SELECT * INTO g FROM public.freelancer_gigs WHERE id = _gig_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This service is no longer available'; END IF;
  IF g.freelancer_id = _client_id THEN RAISE EXCEPTION 'You cannot buy your own service'; END IF;
  IF COALESCE((SELECT account_frozen FROM public.profiles WHERE id = _client_id),false) THEN RAISE EXCEPTION 'This account is frozen'; END IF;
  p := g.packages -> _tier;
  IF p IS NULL OR NOT (p ? 'price') OR NOT (p ? 'delivery_days') THEN RAISE EXCEPTION 'Selected package is incomplete'; END IF;
  price := (p->>'price')::numeric;
  days := (p->>'delivery_days')::integer;
  package_description := COALESCE(p->>'description','');
  IF price <= 0 OR days < 1 OR days > 365 THEN RAISE EXCEPTION 'Invalid package details'; END IF;
  fee := round(price * 0.05,2);
  SELECT * INTO w FROM public.wallets WHERE user_id = _client_id AND currency = 'USD' FOR UPDATE;
  IF NOT FOUND OR w.available < price + fee THEN RAISE EXCEPTION 'Insufficient USD wallet balance. Add funds before buying this package.'; END IF;
  UPDATE public.wallets SET available = available - price - fee, in_escrow = in_escrow + price, updated_at = now()
    WHERE user_id = _client_id AND currency = 'USD';
  INSERT INTO public.jobs(client_id,title,description,category,skills_required,budget_type,budget_min,budget_max,currency,deadline,status)
    VALUES (_client_id,g.title, g.description || E'\n\nPackage: ' || _tier || E'\n' || package_description,
      g.category, ARRAY[]::text[], 'fixed', price, price, 'USD', (current_date + days), 'in_progress')
    RETURNING id INTO j_id;
  INSERT INTO public.contracts(job_id,client_id,freelancer_id,total_amount,currency,terms)
    VALUES (j_id,_client_id,g.freelancer_id,price,'USD',
      'Direct package purchase (' || _tier || '). Delivery in ' || days || ' days. ' || package_description)
    RETURNING id INTO c_id;
  INSERT INTO public.milestones(contract_id,title,description,amount,currency,due_date,position,status)
    VALUES (c_id,g.title,package_description,price,'USD',(current_date + days),1,'funded')
    RETURNING id INTO m_id;
  INSERT INTO public.gig_orders(gig_id,client_id,freelancer_id,contract_id,tier,amount,currency,delivery_days)
    VALUES (_gig_id,_client_id,g.freelancer_id,c_id,_tier,price,'USD',days)
    RETURNING id INTO o_id;
  INSERT INTO public.transactions(user_id,contract_id,milestone_id,kind,amount,currency,note)
    VALUES (_client_id,c_id,m_id,'escrow_fund',price,'USD','Direct package order escrow'),
           (_client_id,c_id,m_id,'commission_client',fee,'USD','5% client fee on package order');
  RETURN jsonb_build_object('order_id',o_id,'contract_id',c_id,'milestone_id',m_id,'amount',price,'client_fee',fee);
END; $$;
REVOKE ALL ON FUNCTION public.create_gig_order(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_gig_order(uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.create_design_contest(_client_id uuid,_title text,_brief text,_category text,_prize numeric,_deadline timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE fee numeric(12,2); w public.wallets%ROWTYPE; contest_id uuid;
BEGIN
  IF NOT public.has_role(_client_id,'client') THEN RAISE EXCEPTION 'Client account required'; END IF;
  IF COALESCE((SELECT account_frozen FROM public.profiles WHERE id = _client_id),false) THEN RAISE EXCEPTION 'This account is frozen'; END IF;
  IF length(trim(_title)) NOT BETWEEN 5 AND 140 OR length(trim(_brief)) NOT BETWEEN 30 AND 5000 THEN RAISE EXCEPTION 'Enter a clear title and contest brief'; END IF;
  IF _prize < 25 OR _prize > 500 THEN RAISE EXCEPTION 'Contest prize must be between $25 and $500'; END IF;
  IF _deadline <= now() OR _deadline > now() + interval '90 days' THEN RAISE EXCEPTION 'Choose a deadline within the next 90 days'; END IF;
  fee := round(_prize * 0.05,2);
  SELECT * INTO w FROM public.wallets WHERE user_id = _client_id AND currency = 'USD' FOR UPDATE;
  IF NOT FOUND OR w.available < _prize + fee THEN RAISE EXCEPTION 'Insufficient USD wallet balance. The prize and 5%% client fee must be available.'; END IF;
  UPDATE public.wallets SET available = available - _prize - fee, in_escrow = in_escrow + _prize, updated_at = now()
    WHERE user_id = _client_id AND currency = 'USD';
  INSERT INTO public.design_contests(client_id,title,brief,category,prize_amount,currency,deadline)
    VALUES (_client_id,trim(_title),trim(_brief),trim(_category),_prize,'USD',_deadline)
    RETURNING id INTO contest_id;
  INSERT INTO public.transactions(user_id,kind,amount,currency,note)
    VALUES (_client_id,'escrow_fund',_prize,'USD','Design contest prize escrow'),
           (_client_id,'commission_client',fee,'USD','5% client fee on contest prize');
  RETURN contest_id;
END; $$;
REVOKE ALL ON FUNCTION public.create_design_contest(uuid,text,text,text,numeric,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_design_contest(uuid,text,text,text,numeric,timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.submit_design_contest_entry(_freelancer_id uuid,_contest_id uuid,_title text,_description text,_work_url text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.design_contests%ROWTYPE; entry_id uuid;
BEGIN
  IF NOT public.has_role(_freelancer_id,'freelancer') THEN RAISE EXCEPTION 'Freelancer account required'; END IF;
  SELECT * INTO c FROM public.design_contests WHERE id = _contest_id FOR UPDATE;
  IF NOT FOUND OR c.status <> 'open' OR c.deadline <= now() THEN RAISE EXCEPTION 'This contest is closed'; END IF;
  IF c.client_id = _freelancer_id THEN RAISE EXCEPTION 'You cannot enter your own contest'; END IF;
  IF length(trim(_title)) NOT BETWEEN 3 AND 120 OR length(trim(_description)) NOT BETWEEN 10 AND 2000
     OR _work_url !~* '^https?://' THEN RAISE EXCEPTION 'Enter a title, description and valid work link'; END IF;
  INSERT INTO public.contest_submissions(contest_id,freelancer_id,title,description,work_url)
    VALUES (_contest_id,_freelancer_id,trim(_title),trim(_description),trim(_work_url))
    RETURNING id INTO entry_id;
  RETURN entry_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'You have already submitted an entry to this contest';
END; $$;
REVOKE ALL ON FUNCTION public.submit_design_contest_entry(uuid,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_design_contest_entry(uuid,uuid,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.choose_design_contest_winner(_client_id uuid,_contest_id uuid,_submission_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.design_contests%ROWTYPE; s public.contest_submissions%ROWTYPE; fee numeric(12,2); payout numeric(12,2);
BEGIN
  SELECT * INTO c FROM public.design_contests WHERE id = _contest_id FOR UPDATE;
  IF NOT FOUND OR c.client_id <> _client_id OR c.status <> 'open' THEN RAISE EXCEPTION 'Contest not found or no longer open'; END IF;
  SELECT * INTO s FROM public.contest_submissions WHERE id = _submission_id AND contest_id = _contest_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found for this contest'; END IF;
  fee := round(c.prize_amount * 0.05,2);
  payout := c.prize_amount - fee;
  UPDATE public.wallets SET in_escrow = in_escrow - c.prize_amount, updated_at = now()
    WHERE user_id = c.client_id AND currency = 'USD' AND in_escrow >= c.prize_amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contest prize escrow is missing'; END IF;
  INSERT INTO public.wallets(user_id,currency,available,in_escrow)
    VALUES (s.freelancer_id,'USD',payout,0)
    ON CONFLICT (user_id,currency) DO UPDATE SET available = public.wallets.available + EXCLUDED.available, updated_at = now();
  UPDATE public.design_contests SET status = 'awarded', winner_submission_id = s.id, updated_at = now() WHERE id = c.id;
  UPDATE public.contest_submissions SET status = CASE WHEN id = s.id THEN 'winner' ELSE 'not_selected' END WHERE contest_id = c.id;
  INSERT INTO public.transactions(user_id,kind,amount,currency,note)
    VALUES (s.freelancer_id,'escrow_release',payout,'USD','Winning design contest prize'),
           (s.freelancer_id,'commission_freelancer',fee,'USD','5% freelancer fee on contest prize');
  RETURN jsonb_build_object('winner_id',s.freelancer_id,'payout',payout,'fee',fee);
END; $$;
REVOKE ALL ON FUNCTION public.choose_design_contest_winner(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.choose_design_contest_winner(uuid,uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_design_contest(_client_id uuid,_contest_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.design_contests%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.design_contests WHERE id = _contest_id FOR UPDATE;
  IF NOT FOUND OR c.client_id <> _client_id OR c.status <> 'open' THEN RAISE EXCEPTION 'Contest not found or no longer open'; END IF;
  IF EXISTS (SELECT 1 FROM public.contest_submissions WHERE contest_id = c.id) THEN
    RAISE EXCEPTION 'A contest with entries cannot be cancelled. Choose a winner or contact support.';
  END IF;
  UPDATE public.wallets SET in_escrow = in_escrow - c.prize_amount, available = available + c.prize_amount, updated_at = now()
    WHERE user_id = c.client_id AND currency = 'USD' AND in_escrow >= c.prize_amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contest prize escrow is missing'; END IF;
  UPDATE public.design_contests SET status = 'cancelled', updated_at = now() WHERE id = c.id;
  INSERT INTO public.transactions(user_id,kind,amount,currency,note)
    VALUES (c.client_id,'escrow_refund',c.prize_amount,'USD','Cancelled design contest prize refund');
END; $$;
REVOKE ALL ON FUNCTION public.cancel_design_contest(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_design_contest(uuid,uuid) TO service_role;
