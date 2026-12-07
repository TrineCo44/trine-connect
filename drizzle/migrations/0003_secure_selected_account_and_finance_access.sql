CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _caller uuid := auth.uid();
BEGIN
  IF _caller IS NOT NULL AND _user_id IS DISTINCT FROM _caller THEN
    RAISE EXCEPTION 'has_role may only be used to check your own roles';
  END IF;

  IF _caller IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = _caller AND p.account_frozen = true
  ) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _user_id AND ur.role = _role
  );
END;
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

DROP POLICY IF EXISTS "Signed-in users can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Profiles are readable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins read all profiles" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Admins read all profiles" ON public.profiles
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
REVOKE SELECT ON public.profiles FROM anon;
GRANT SELECT ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Signed-in users can read freelancer profiles" ON public.freelancer_profiles;
DROP POLICY IF EXISTS "Freelancer profiles are public" ON public.freelancer_profiles;
DROP POLICY IF EXISTS "Signed-in users can read portfolio items" ON public.portfolio_items;
DROP POLICY IF EXISTS "Portfolio items are public" ON public.portfolio_items;
REVOKE SELECT ON public.freelancer_profiles FROM anon;
REVOKE SELECT ON public.portfolio_items FROM anon;
GRANT SELECT ON public.freelancer_profiles TO authenticated;
GRANT SELECT ON public.portfolio_items TO authenticated;

DROP POLICY IF EXISTS "Reviews of public freelancers are readable by anyone" ON public.reviews;
DROP POLICY IF EXISTS "Signed-in users read freelancer or own reviews" ON public.reviews;
DROP POLICY IF EXISTS "Review participants read their reviews" ON public.reviews;
CREATE POLICY "Review participants read their reviews" ON public.reviews
  FOR SELECT TO authenticated
  USING (auth.uid() = reviewer_id OR auth.uid() = reviewee_id);
REVOKE SELECT ON public.reviews FROM anon;

DROP POLICY IF EXISTS "Parties update cancellation" ON public.contract_cancellation_requests;
REVOKE UPDATE ON public.contract_cancellation_requests FROM anon, authenticated;

DROP POLICY IF EXISTS "Freelancer updates own pending proposal" ON public.proposals;
DROP POLICY IF EXISTS "Client updates status on own job proposals" ON public.proposals;
REVOKE UPDATE ON public.proposals FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.accept_proposal(_proposal_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _actor uuid := auth.uid();
  _proposal public.proposals%ROWTYPE;
  _job public.jobs%ROWTYPE;
  _contract_id uuid;
  _due_date date;
BEGIN
  IF _actor IS NULL OR NOT public.has_role(_actor, 'client'::public.app_role) THEN
    RAISE EXCEPTION 'An active client account is required';
  END IF;

  SELECT * INTO _proposal
  FROM public.proposals
  WHERE id = _proposal_id
  FOR UPDATE;
  IF NOT FOUND OR _proposal.status <> 'pending' THEN
    RAISE EXCEPTION 'This proposal has already been processed';
  END IF;

  SELECT * INTO _job
  FROM public.jobs
  WHERE id = _proposal.job_id
  FOR UPDATE;
  IF NOT FOUND OR _job.client_id IS DISTINCT FROM _actor OR _job.status <> 'open' THEN
    RAISE EXCEPTION 'This job is no longer accepting proposals';
  END IF;
  IF _proposal.currency IS DISTINCT FROM _job.currency THEN
    RAISE EXCEPTION 'Proposal currency must match the job currency';
  END IF;

  _due_date := CURRENT_DATE + GREATEST(_proposal.delivery_days, 1);
  INSERT INTO public.contracts (
    job_id, proposal_id, client_id, freelancer_id, total_amount, currency, status, terms
  ) VALUES (
    _job.id, _proposal.id, _actor, _proposal.freelancer_id, _proposal.bid_amount,
    _proposal.currency, 'active', 'Delivery in ' || _proposal.delivery_days || ' days'
  ) RETURNING id INTO _contract_id;

  INSERT INTO public.milestones (
    contract_id, title, description, amount, currency, due_date, position
  ) VALUES (
    _contract_id, _job.title, 'Full project delivery', _proposal.bid_amount,
    _proposal.currency, _due_date, 1
  );

  UPDATE public.proposals SET status = 'accepted' WHERE id = _proposal.id;
  UPDATE public.proposals SET status = 'declined'
    WHERE job_id = _job.id AND id <> _proposal.id AND status = 'pending';
  UPDATE public.jobs SET status = 'in_progress' WHERE id = _job.id AND status = 'open';

  RETURN _contract_id;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_proposal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_proposal(uuid) TO authenticated;

REVOKE UPDATE ON public.milestones FROM anon, authenticated;
GRANT UPDATE (status, submission_note, submitted_at, approved_at, released_at)
  ON public.milestones TO authenticated;

REVOKE UPDATE ON public.payment_milestones FROM anon, authenticated;
DROP POLICY IF EXISTS "pms_parties_update" ON public.payment_milestones;

REVOKE INSERT, UPDATE ON public.freelancer_profiles FROM authenticated;
GRANT INSERT (user_id, bio, skills, hourly_rate, hourly_rate_currency, portfolio_urls, years_experience, languages)
  ON public.freelancer_profiles TO authenticated;
GRANT UPDATE (user_id, bio, skills, hourly_rate, hourly_rate_currency, portfolio_urls, years_experience, languages)
  ON public.freelancer_profiles TO authenticated;

DROP POLICY IF EXISTS "Admins update withdrawals" ON public.withdrawal_requests;
REVOKE UPDATE ON public.withdrawal_requests FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_withdrawal(
  _withdrawal_id uuid,
  _status public.withdrawal_status,
  _admin_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _request public.withdrawal_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Administrator access is required';
  END IF;

  SELECT * INTO _request
  FROM public.withdrawal_requests
  WHERE id = _withdrawal_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Withdrawal request not found';
  END IF;

  IF _request.status <> _status AND NOT (
    (_request.status = 'pending' AND _status IN ('processing', 'completed', 'rejected')) OR
    (_request.status = 'processing' AND _status IN ('completed', 'rejected'))
  ) THEN
    RAISE EXCEPTION 'This withdrawal status change is not allowed';
  END IF;

  IF _request.status <> _status AND _status = 'rejected' THEN
    UPDATE public.wallets
    SET available = available + _request.amount, updated_at = now()
    WHERE user_id = _request.user_id AND currency::text = _request.currency;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Wallet not found for withdrawal refund';
    END IF;

    INSERT INTO public.transactions (user_id, kind, amount, currency, note)
    VALUES (
      _request.user_id, 'deposit', _request.amount, _request.currency::public.currency_code,
      'Withdrawal #' || left(_request.id::text, 8) || ' rejected — refunded'
    );
  END IF;

  UPDATE public.withdrawal_requests
  SET status = _status,
      admin_note = COALESCE(_admin_note, admin_note),
      processed_at = CASE WHEN _status = 'pending' THEN NULL ELSE now() END,
      processed_by = auth.uid()
  WHERE id = _request.id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_update_withdrawal(uuid, public.withdrawal_status, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_withdrawal(uuid, public.withdrawal_status, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.complete_mutual_contract_cancellation(_cancellation_id uuid, _actor_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r public.contract_cancellation_requests%ROWTYPE;
  c public.contracts%ROWTYPE;
  _refund numeric := 0;
  milestone record;
BEGIN
  SELECT * INTO r FROM public.contract_cancellation_requests WHERE id = _cancellation_id FOR UPDATE;
  IF NOT FOUND OR r.status <> 'pending' THEN
    RAISE EXCEPTION 'Cancellation request is no longer pending';
  END IF;

  SELECT * INTO c FROM public.contracts WHERE id = r.contract_id FOR UPDATE;
  IF NOT FOUND OR c.status <> 'active' THEN
    RAISE EXCEPTION 'Only active contracts can be cancelled';
  END IF;
  IF _actor_id IS NULL OR _actor_id NOT IN (c.client_id, c.freelancer_id) OR _actor_id = r.requested_by THEN
    RAISE EXCEPTION 'Cancellation must be accepted by the other contract party';
  END IF;
  IF EXISTS (SELECT 1 FROM public.milestones WHERE contract_id = c.id AND status = 'disputed') THEN
    RAISE EXCEPTION 'Resolve disputed milestones before cancelling the contract';
  END IF;

  SELECT COALESCE(sum(amount), 0) INTO _refund
  FROM public.milestones
  WHERE contract_id = c.id AND status IN ('funded', 'submitted');

  FOR milestone IN
    SELECT id, amount, currency FROM public.milestones
    WHERE contract_id = c.id AND status IN ('funded', 'submitted') FOR UPDATE
  LOOP
    UPDATE public.wallets
    SET in_escrow = in_escrow - milestone.amount,
        available = available + milestone.amount,
        updated_at = now()
    WHERE user_id = c.client_id AND currency = milestone.currency
      AND in_escrow >= milestone.amount;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cannot refund milestone %: client escrow balance is insufficient', milestone.id;
    END IF;

    UPDATE public.milestones SET status = 'refunded', updated_at = now() WHERE id = milestone.id;
    INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES (c.client_id, c.id, milestone.id, 'escrow_refund', milestone.amount, milestone.currency, 'Mutual contract cancellation');
  END LOOP;

  UPDATE public.milestones SET status = 'refunded', updated_at = now()
  WHERE contract_id = c.id AND status = 'pending';
  UPDATE public.contracts SET status = 'cancelled', updated_at = now() WHERE id = c.id;
  UPDATE public.contract_cancellation_requests
  SET status = 'confirmed', responded_by = _actor_id, responded_at = now()
  WHERE id = r.id;
  PERFORM public.notify_user(c.client_id, 'system', 'Contract cancelled by mutual agreement',
    format('Unspent escrow of %s was returned to your wallet', _refund), format('/contracts/%s', c.id));
  PERFORM public.notify_user(c.freelancer_id, 'system', 'Contract cancelled by mutual agreement',
    r.reason, format('/contracts/%s', c.id));
  RETURN _refund;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid) TO service_role;