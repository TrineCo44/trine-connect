CREATE OR REPLACE FUNCTION public.fund_milestone_from_wallet(_milestone_id uuid)
RETURNS TABLE (escrow_amount numeric, client_fee numeric, total_charge numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _contract_id uuid;
  _milestone public.milestones%ROWTYPE;
  _contract public.contracts%ROWTYPE;
  _amount numeric(14,2);
  _fee numeric(14,2);
  _total numeric(14,2);
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  SELECT m.contract_id INTO _contract_id FROM public.milestones m WHERE m.id = _milestone_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO _contract FROM public.contracts c WHERE c.id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;
  SELECT * INTO _milestone FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR _milestone.contract_id IS DISTINCT FROM _contract.id THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  IF _contract.client_id IS DISTINCT FROM _user_id THEN RAISE EXCEPTION 'Only the contract client can fund this milestone'; END IF;
  IF _contract.status::text <> 'active' OR _milestone.status::text <> 'pending' THEN RAISE EXCEPTION 'Only pending milestones on active contracts can be funded'; END IF;
  _amount := round(_milestone.amount, 2);
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'Invalid milestone amount'; END IF;
  _fee := round(_amount * 0.05, 2);
  _total := _amount + _fee;
  UPDATE public.wallets SET available = available - _total, in_escrow = in_escrow + _amount, updated_at = now()
   WHERE user_id = _user_id AND currency = _milestone.currency AND available >= _total;
  IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient available wallet balance. The milestone amount plus the 5%% client fee is required.'; END IF;
  UPDATE public.milestones SET status = 'funded', updated_at = now() WHERE id = _milestone.id AND status = 'pending';
  INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
  VALUES
    (_user_id, _milestone.contract_id, _milestone.id, 'escrow_fund', _amount, _milestone.currency, 'Escrow funding'),
    (_user_id, _milestone.contract_id, _milestone.id, 'commission_client', _fee, _milestone.currency, '5% client fee');
  PERFORM public.notify_user(_contract.freelancer_id, 'milestone_funded', 'Milestone funded', _milestone.title, format('/contracts/%s', _milestone.contract_id));
  RETURN QUERY SELECT _amount, _fee, _total;
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_milestone_release(_milestone_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _contract_id uuid;
  _milestone public.milestones%ROWTYPE;
  _contract public.contracts%ROWTYPE;
  _submission_id uuid;
  _amount numeric(14,2);
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  SELECT m.contract_id INTO _contract_id FROM public.milestones m WHERE m.id = _milestone_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO _contract FROM public.contracts c WHERE c.id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;
  SELECT * INTO _milestone FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR _milestone.contract_id IS DISTINCT FROM _contract.id THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  IF _contract.client_id IS DISTINCT FROM _user_id THEN RAISE EXCEPTION 'Only the contract client can approve this milestone'; END IF;
  IF _contract.status::text <> 'active' OR _milestone.status::text <> 'submitted' THEN RAISE EXCEPTION 'Only submitted milestones on active contracts can be approved'; END IF;
  _amount := round(_milestone.amount, 2);
  UPDATE public.wallets SET in_escrow = in_escrow - _amount, updated_at = now()
   WHERE user_id = _contract.client_id AND currency = _milestone.currency AND in_escrow >= _amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client escrow balance is insufficient for this release'; END IF;
  INSERT INTO public.wallets (user_id, currency, available, in_escrow)
  VALUES (_contract.freelancer_id, _milestone.currency, _amount, 0)
  ON CONFLICT (user_id, currency)
  DO UPDATE SET available = public.wallets.available + EXCLUDED.available, updated_at = now();
  UPDATE public.milestones SET status = 'released', approved_at = now(), released_at = now(), updated_at = now()
   WHERE id = _milestone.id AND status = 'submitted';
  SELECT ms.id INTO _submission_id FROM public.milestone_submissions ms
   WHERE ms.milestone_id = _milestone.id ORDER BY ms.created_at DESC LIMIT 1;
  IF _submission_id IS NOT NULL THEN
    UPDATE public.milestone_submissions SET status = 'approved', reviewed_at = now() WHERE id = _submission_id;
  END IF;
  INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
  VALUES
    (_contract.freelancer_id, _milestone.contract_id, _milestone.id, 'escrow_release', _amount, _milestone.currency, 'Milestone released'),
    (_contract.freelancer_id, _milestone.contract_id, _milestone.id, 'commission_freelancer', 0, _milestone.currency, '0% freelancer platform commission — client pays 5% platform fee');
  PERFORM public.notify_user(_contract.freelancer_id, 'milestone_released', 'Work approved — payment released', _milestone.title, format('/contracts/%s', _milestone.contract_id));
  RETURN _amount;
END;
$function$;

CREATE OR REPLACE FUNCTION public.open_milestone_dispute(_milestone_id uuid, _reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _contract_id uuid;
  _milestone public.milestones%ROWTYPE;
  _contract public.contracts%ROWTYPE;
  _dispute_id uuid;
  _other_party uuid;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  IF _reason IS NULL OR length(trim(_reason)) < 10 OR length(_reason) > 2000 THEN
    RAISE EXCEPTION 'Dispute reason must be between 10 and 2000 characters';
  END IF;
  SELECT m.contract_id INTO _contract_id FROM public.milestones m WHERE m.id = _milestone_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO _contract FROM public.contracts c WHERE c.id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;
  SELECT * INTO _milestone FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR _milestone.contract_id IS DISTINCT FROM _contract.id THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  IF _user_id NOT IN (_contract.client_id, _contract.freelancer_id) THEN RAISE EXCEPTION 'Only a contract party can open a dispute'; END IF;
  IF _contract.status::text <> 'active' OR _milestone.status::text NOT IN ('funded', 'submitted') THEN
    RAISE EXCEPTION 'Only funded or submitted milestones on active contracts can be disputed';
  END IF;
  UPDATE public.milestones SET status = 'disputed', updated_at = now() WHERE id = _milestone.id;
  INSERT INTO public.disputes (milestone_id, opened_by, reason)
  VALUES (_milestone.id, _user_id, trim(_reason)) RETURNING id INTO _dispute_id;
  _other_party := CASE WHEN _user_id = _contract.client_id THEN _contract.freelancer_id ELSE _contract.client_id END;
  PERFORM public.notify_user(_other_party, 'dispute_opened', 'A milestone dispute was opened', _milestone.title, format('/contracts/%s', _milestone.contract_id));
  RETURN _dispute_id;
END;
$function$;
