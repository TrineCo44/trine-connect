CREATE OR REPLACE FUNCTION public.open_milestone_dispute(_milestone_id uuid, _reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := auth.uid();
  _milestone public.milestones%ROWTYPE;
  _contract public.contracts%ROWTYPE;
  _dispute_id uuid;
  _other_party uuid;
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Authentication is required'; END IF;
  IF _reason IS NULL OR length(trim(_reason)) < 10 OR length(_reason) > 2000 THEN
    RAISE EXCEPTION 'Dispute reason must be between 10 and 2000 characters';
  END IF;
  SELECT * INTO _milestone FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Milestone not found'; END IF;
  SELECT * INTO _contract FROM public.contracts c WHERE c.id = _milestone.contract_id FOR UPDATE;
  IF NOT FOUND OR _user_id NOT IN (_contract.client_id, _contract.freelancer_id) THEN
    RAISE EXCEPTION 'Only a contract party can open a dispute';
  END IF;
  IF _contract.status::text <> 'active' OR _milestone.status::text NOT IN ('funded', 'submitted') THEN
    RAISE EXCEPTION 'Only funded or submitted milestones on active contracts can be disputed';
  END IF;
  UPDATE public.milestones SET status = 'disputed', updated_at = now() WHERE id = _milestone.id;
  INSERT INTO public.disputes (milestone_id, opened_by, reason)
  VALUES (_milestone.id, _user_id, trim(_reason)) RETURNING id INTO _dispute_id;
  _other_party := CASE WHEN _user_id = _contract.client_id THEN _contract.freelancer_id ELSE _contract.client_id END;
  PERFORM public.notify_user(_other_party, 'dispute_opened', 'A milestone dispute was opened',
    _milestone.title, format('/contracts/%s', _milestone.contract_id));
  RETURN _dispute_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.open_milestone_dispute(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_milestone_dispute(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.auto_release_submitted_milestones()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  milestone record;
  amount numeric(14,2);
  freelancer_fee numeric(14,2);
  freelancer_payout numeric(14,2);
  latest_submission_id uuid;
  released_count integer := 0;
BEGIN
  FOR milestone IN
    SELECT m.id, m.contract_id, m.title, m.amount, m.currency, c.client_id, c.freelancer_id
    FROM public.milestones m
    JOIN public.contracts c ON c.id = m.contract_id
    WHERE m.status = 'submitted'
      AND c.status = 'active'
      AND m.submitted_at <= now() - interval '14 days'
    ORDER BY m.submitted_at
    FOR UPDATE OF m SKIP LOCKED
  LOOP
    amount := round(milestone.amount, 2);
    freelancer_fee := 0.00;
    freelancer_payout := amount;

    UPDATE public.wallets
    SET in_escrow = in_escrow - amount, updated_at = now()
    WHERE user_id = milestone.client_id AND currency = milestone.currency AND in_escrow >= amount;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cannot auto-release milestone %: client escrow balance is insufficient', milestone.id; END IF;

    INSERT INTO public.wallets (user_id, currency, available, in_escrow)
    VALUES (milestone.freelancer_id, milestone.currency, freelancer_payout, 0)
    ON CONFLICT (user_id, currency)
    DO UPDATE SET available = public.wallets.available + EXCLUDED.available, updated_at = now();

    UPDATE public.milestones
    SET status = 'released', approved_at = now(), released_at = now(), updated_at = now()
    WHERE id = milestone.id AND status = 'submitted';

    SELECT id INTO latest_submission_id FROM public.milestone_submissions
    WHERE milestone_id = milestone.id ORDER BY created_at DESC LIMIT 1;
    IF latest_submission_id IS NOT NULL THEN
      UPDATE public.milestone_submissions SET status = 'approved', reviewed_at = now()
      WHERE id = latest_submission_id;
    END IF;

    INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES
      (milestone.freelancer_id, milestone.contract_id, milestone.id, 'escrow_release', freelancer_payout, milestone.currency, 'Auto-released after 14 days'),
      (milestone.freelancer_id, milestone.contract_id, milestone.id, 'commission_freelancer', 0, milestone.currency, '0% freelancer platform commission — client pays 5% platform fee');

    PERFORM public.notify_user(milestone.freelancer_id, 'milestone_released',
      'Milestone auto-released — payment released', milestone.title, format('/contracts/%s', milestone.contract_id));
    PERFORM public.notify_user(milestone.client_id, 'milestone_released',
      'Milestone auto-released', format('%s was released after 14 days without a review', milestone.title),
      format('/contracts/%s', milestone.contract_id));
    released_count := released_count + 1;
  END LOOP;
  RETURN released_count;
END;
$function$;
