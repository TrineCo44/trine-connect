ALTER TABLE public.gig_orders
  ADD COLUMN IF NOT EXISTS revisions integer NOT NULL DEFAULT 1 CHECK (revisions BETWEEN 0 AND 20);

CREATE OR REPLACE FUNCTION public.create_gig_order(_client_id uuid, _gig_id uuid, _tier text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.freelancer_gigs%ROWTYPE;
  p jsonb;
  price numeric(12,2);
  days integer;
  revisions_count integer;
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
  IF NOT public.has_role(g.freelancer_id,'freelancer') THEN RAISE EXCEPTION 'This seller no longer has an active freelancer account'; END IF;
  IF COALESCE((SELECT account_frozen FROM public.profiles WHERE id = _client_id),false)
    OR COALESCE((SELECT account_frozen FROM public.profiles WHERE id = g.freelancer_id),false) THEN
    RAISE EXCEPTION 'This account is frozen';
  END IF;
  p := g.packages -> _tier;
  IF p IS NULL OR NOT (p ? 'price') OR NOT (p ? 'delivery_days') THEN RAISE EXCEPTION 'Selected package is incomplete'; END IF;
  price := (p->>'price')::numeric;
  days := (p->>'delivery_days')::integer;
  revisions_count := COALESCE((p->>'revisions')::integer,1);
  package_description := COALESCE(p->>'description','');
  IF price <= 0 OR days < 1 OR days > 365 OR revisions_count < 0 OR revisions_count > 20 THEN RAISE EXCEPTION 'Invalid package details'; END IF;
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
      'Direct package purchase (' || _tier || '). Delivery in ' || days || ' days. ' ||
      revisions_count || ' revisions included. ' || package_description)
    RETURNING id INTO c_id;
  INSERT INTO public.milestones(contract_id,title,description,amount,currency,due_date,position,status)
    VALUES (c_id,g.title,package_description || E'\nIncluded revisions: ' || revisions_count,price,'USD',(current_date + days),1,'funded')
    RETURNING id INTO m_id;
  INSERT INTO public.gig_orders(gig_id,client_id,freelancer_id,contract_id,tier,amount,currency,delivery_days,revisions)
    VALUES (_gig_id,_client_id,g.freelancer_id,c_id,_tier,price,'USD',days,revisions_count)
    RETURNING id INTO o_id;
  INSERT INTO public.transactions(user_id,contract_id,milestone_id,kind,amount,currency,note)
    VALUES (_client_id,c_id,m_id,'escrow_fund',price,'USD','Direct package order escrow'),
           (_client_id,c_id,m_id,'commission_client',fee,'USD','5% client fee on package order');
  PERFORM public.notify_user(g.freelancer_id,'system','New package order',g.title,'/contracts/' || c_id::text);
  RETURN jsonb_build_object('order_id',o_id,'contract_id',c_id,'milestone_id',m_id,'amount',price,'client_fee',fee,'revisions',revisions_count);
END; $$;

CREATE OR REPLACE FUNCTION public.submit_design_contest_entry(_freelancer_id uuid,_contest_id uuid,_title text,_description text,_work_url text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.design_contests%ROWTYPE; entry_id uuid;
BEGIN
  IF NOT public.has_role(_freelancer_id,'freelancer') THEN RAISE EXCEPTION 'Freelancer account required'; END IF;
  IF COALESCE((SELECT account_frozen FROM public.profiles WHERE id = _freelancer_id),false) THEN
    RAISE EXCEPTION 'This account is frozen';
  END IF;
  SELECT * INTO c FROM public.design_contests WHERE id = _contest_id FOR UPDATE;
  IF NOT FOUND OR c.status <> 'open' OR c.deadline <= now() THEN RAISE EXCEPTION 'This contest is closed'; END IF;
  IF c.client_id = _freelancer_id THEN RAISE EXCEPTION 'You cannot enter your own contest'; END IF;
  IF length(trim(_title)) NOT BETWEEN 3 AND 120 OR length(trim(_description)) NOT BETWEEN 10 AND 2000
     OR _work_url !~* '^https?://' THEN RAISE EXCEPTION 'Enter a title, description and valid work link'; END IF;
  INSERT INTO public.contest_submissions(contest_id,freelancer_id,title,description,work_url)
    VALUES (_contest_id,_freelancer_id,trim(_title),trim(_description),trim(_work_url))
    RETURNING id INTO entry_id;
  PERFORM public.notify_user(c.client_id,'system','New contest submission',trim(_title),'/contests/' || c.id::text);
  RETURN entry_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'You have already submitted an entry to this contest';
END; $$;
