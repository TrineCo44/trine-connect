ALTER TYPE public.transaction_kind ADD VALUE IF NOT EXISTS 'commission_refund';

CREATE OR REPLACE FUNCTION public.resolve_milestone_dispute(
  _admin_id uuid,
  _dispute_id uuid,
  _decision text,
  _refund_client_fee boolean,
  _resolution_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  _user_id uuid := _admin_id;
  _milestone_id uuid;
  _contract_id uuid;
  _dispute public.disputes%ROWTYPE;
  _milestone public.milestones%ROWTYPE;
  _contract public.contracts%ROWTYPE;
  _amount numeric(14,2);
  _fee numeric(14,2);
  _client_refund numeric(14,2);
  _submission_id uuid;
BEGIN
  IF _user_id IS NULL OR NOT public.has_role(_user_id, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF _decision NOT IN ('release', 'refund') THEN
    RAISE EXCEPTION 'Choose release or refund';
  END IF;
  IF _resolution_note IS NULL OR length(trim(_resolution_note)) < 10 OR length(_resolution_note) > 2000 THEN
    RAISE EXCEPTION 'Resolution note must be between 10 and 2000 characters';
  END IF;

  SELECT d.milestone_id INTO _milestone_id FROM public.disputes d WHERE d.id = _dispute_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Dispute not found'; END IF;
  SELECT m.contract_id INTO _contract_id FROM public.milestones m WHERE m.id = _milestone_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Disputed milestone not found'; END IF;
  SELECT * INTO _contract FROM public.contracts c WHERE c.id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;
  SELECT * INTO _milestone FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR _milestone.contract_id IS DISTINCT FROM _contract.id THEN RAISE EXCEPTION 'Disputed milestone not found'; END IF;
  SELECT * INTO _dispute FROM public.disputes d WHERE d.id = _dispute_id FOR UPDATE;
  IF NOT FOUND OR _dispute.status <> 'open' OR _milestone.status::text <> 'disputed' THEN
    RAISE EXCEPTION 'This dispute is no longer open';
  END IF;

  _amount := round(_milestone.amount, 2);
  _fee := round(_amount * 0.05, 2);
  _client_refund := CASE WHEN _decision = 'refund' THEN _amount ELSE 0 END;
  IF _decision = 'refund' AND coalesce(_refund_client_fee, false) THEN
    _client_refund := _client_refund + _fee;
  END IF;

  UPDATE public.wallets
     SET in_escrow = in_escrow - _amount, updated_at = now()
   WHERE user_id = _contract.client_id
     AND currency = _milestone.currency
     AND in_escrow >= _amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client escrow balance is insufficient for dispute resolution'; END IF;

  IF _decision = 'release' THEN
    INSERT INTO public.wallets (user_id, currency, available, in_escrow)
    VALUES (_contract.freelancer_id, _milestone.currency, _amount, 0)
    ON CONFLICT (user_id, currency)
    DO UPDATE SET available = public.wallets.available + EXCLUDED.available, updated_at = now();

    UPDATE public.milestones
       SET status = 'released', approved_at = now(), released_at = now(), updated_at = now()
     WHERE id = _milestone.id;
    UPDATE public.disputes
       SET status = 'resolved_release', resolution_note = trim(_resolution_note),
           resolved_by = _user_id, resolved_at = now()
     WHERE id = _dispute.id;
    INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES
      (_contract.freelancer_id, _contract.id, _milestone.id, 'escrow_release', _amount, _milestone.currency, 'Dispute resolved in freelancer favor'),
      (_contract.freelancer_id, _contract.id, _milestone.id, 'commission_freelancer', 0, _milestone.currency, '0% freelancer platform commission — client pays 5% platform fee');
  ELSE
    UPDATE public.wallets
       SET available = available + _client_refund, updated_at = now()
     WHERE user_id = _contract.client_id AND currency = _milestone.currency;
    IF NOT FOUND THEN RAISE EXCEPTION 'Client wallet is missing for dispute refund'; END IF;

    UPDATE public.milestones SET status = 'refunded', updated_at = now() WHERE id = _milestone.id;
    UPDATE public.disputes
       SET status = 'resolved_refund', resolution_note = trim(_resolution_note),
           resolved_by = _user_id, resolved_at = now()
     WHERE id = _dispute.id;
    INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES (_contract.client_id, _contract.id, _milestone.id, 'escrow_refund', _amount, _milestone.currency, 'Dispute resolved in client favor');
    IF coalesce(_refund_client_fee, false) THEN
      INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
      VALUES (_contract.client_id, _contract.id, _milestone.id, 'commission_refund', _fee, _milestone.currency, '5% client platform fee refunded by dispute resolution');
    END IF;
  END IF;

  SELECT ms.id INTO _submission_id FROM public.milestone_submissions ms
   WHERE ms.milestone_id = _milestone.id ORDER BY ms.created_at DESC LIMIT 1;
  IF _submission_id IS NOT NULL THEN
    UPDATE public.milestone_submissions
       SET status = CASE WHEN _decision = 'release' THEN 'approved' ELSE 'rejected' END,
           reviewed_at = now()
     WHERE id = _submission_id;
  END IF;

  PERFORM public.notify_user(
    _contract.client_id, 'system',
    CASE WHEN _decision = 'release' THEN 'Dispute resolved — payment released' ELSE 'Dispute resolved — funds refunded' END,
    _milestone.title, format('/contracts/%s', _contract.id)
  );
  PERFORM public.notify_user(
    _contract.freelancer_id, 'system',
    CASE WHEN _decision = 'release' THEN 'Dispute resolved — payment released' ELSE 'Dispute resolved — refund issued' END,
    _milestone.title, format('/contracts/%s', _contract.id)
  );

  RETURN jsonb_build_object(
    'decision', _decision,
    'freelancer_amount', CASE WHEN _decision = 'release' THEN _amount ELSE 0 END,
    'client_refund', _client_refund,
    'client_fee_refunded', (_decision = 'refund' AND coalesce(_refund_client_fee, false))
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_milestone_dispute(uuid, uuid, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_milestone_dispute(uuid, uuid, text, boolean, text) TO service_role;
