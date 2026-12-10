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
  _client_wallet public.wallets%ROWTYPE;
  _freelancer_wallet public.wallets%ROWTYPE;
  _amount numeric(14,2);
  _fee numeric(14,2);
  _client_refund numeric(14,2);
  _currency_code text;
  _submission_id uuid;
  _client_wallet_account_id uuid;
  _client_escrow_account_id uuid;
  _freelancer_wallet_account_id uuid;
  _fee_revenue_account_id uuid;
  _journal_id uuid;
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

  SELECT d.milestone_id INTO _milestone_id
    FROM public.disputes d WHERE d.id = _dispute_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Dispute not found'; END IF;

  SELECT m.contract_id INTO _contract_id
    FROM public.milestones m WHERE m.id = _milestone_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Disputed milestone not found'; END IF;

  SELECT * INTO _contract
    FROM public.contracts c WHERE c.id = _contract_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contract not found'; END IF;

  SELECT * INTO _milestone
    FROM public.milestones m WHERE m.id = _milestone_id FOR UPDATE;
  IF NOT FOUND OR _milestone.contract_id IS DISTINCT FROM _contract.id THEN
    RAISE EXCEPTION 'Disputed milestone not found';
  END IF;

  SELECT * INTO _dispute
    FROM public.disputes d WHERE d.id = _dispute_id FOR UPDATE;
  IF NOT FOUND OR _dispute.status <> 'open' OR _milestone.status::text <> 'disputed' THEN
    RAISE EXCEPTION 'This dispute is no longer open';
  END IF;

  _amount := round(_milestone.amount, 2);
  _fee := round(_amount * 0.05, 2);
  _currency_code := _milestone.currency::text;
  IF _amount IS NULL OR _amount <= 0 THEN
    RAISE EXCEPTION 'Disputed milestone amount is invalid';
  END IF;

  _client_refund := CASE WHEN _decision = 'refund' THEN _amount ELSE 0 END;
  IF _decision = 'refund' AND coalesce(_refund_client_fee, false) THEN
    _client_refund := _client_refund + _fee;
  END IF;

  PERFORM 1
    FROM public.wallets
   WHERE user_id IN (_contract.client_id, _contract.freelancer_id)
     AND currency::text = _currency_code
   ORDER BY user_id
   FOR UPDATE;

  SELECT * INTO _client_wallet
    FROM public.wallets
   WHERE user_id = _contract.client_id
     AND currency::text = _currency_code;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client wallet is missing for dispute resolution';
  END IF;

  SELECT * INTO _freelancer_wallet
    FROM public.wallets
   WHERE user_id = _contract.freelancer_id
     AND currency::text = _currency_code;

  PERFORM public.trine_ensure_wallet_opening_balance(
    _contract.client_id, _currency_code,
    _client_wallet.available, _client_wallet.in_escrow, _user_id
  );
  PERFORM public.trine_ensure_wallet_opening_balance(
    _contract.freelancer_id, _currency_code,
    coalesce(_freelancer_wallet.available, 0),
    coalesce(_freelancer_wallet.in_escrow, 0), _user_id
  );

  UPDATE public.wallets
     SET in_escrow = in_escrow - _amount, updated_at = now()
   WHERE user_id = _contract.client_id
     AND currency::text = _currency_code
     AND in_escrow >= _amount;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client escrow balance is insufficient for dispute resolution';
  END IF;

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES
    ('wallet:' || _contract.client_id::text || ':' || _currency_code,
     'User available wallet liability', 'liability', _contract.client_id, _currency_code, false),
    ('escrow:' || _contract.client_id::text || ':' || _currency_code,
     'Client escrow liability', 'liability', _contract.client_id, _currency_code, false)
  ON CONFLICT (account_code) DO NOTHING;

  SELECT id INTO _client_wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || _contract.client_id::text || ':' || _currency_code
     AND owner_user_id = _contract.client_id AND currency = _currency_code;
  SELECT id INTO _client_escrow_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'escrow:' || _contract.client_id::text || ':' || _currency_code
     AND owner_user_id = _contract.client_id AND currency = _currency_code;
  IF _client_wallet_account_id IS NULL OR _client_escrow_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize client dispute ledger accounts';
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    'DR-' || replace(_dispute.id::text, '-', ''),
    'dispute_resolution', _dispute.id::text, _currency_code, 'draft',
    CASE WHEN _decision = 'release'
      THEN 'Dispute resolved in freelancer favor'
      ELSE 'Dispute resolved in client favor'
    END,
    _user_id
  ) RETURNING id INTO _journal_id;

  IF _decision = 'release' THEN
    INSERT INTO public.wallets (user_id, currency, available, in_escrow)
    VALUES (_contract.freelancer_id, _milestone.currency, _amount, 0)
    ON CONFLICT (user_id, currency)
    DO UPDATE SET available = public.wallets.available + EXCLUDED.available, updated_at = now();

    INSERT INTO public.trine_ledger_accounts(
      account_code, account_name, account_type, owner_user_id, currency, is_system
    ) VALUES (
      'wallet:' || _contract.freelancer_id::text || ':' || _currency_code,
      'User available wallet liability', 'liability', _contract.freelancer_id, _currency_code, false
    )
    ON CONFLICT (account_code) DO NOTHING;

    SELECT id INTO _freelancer_wallet_account_id
      FROM public.trine_ledger_accounts
     WHERE account_code = 'wallet:' || _contract.freelancer_id::text || ':' || _currency_code
       AND owner_user_id = _contract.freelancer_id AND currency = _currency_code;
    IF _freelancer_wallet_account_id IS NULL THEN
      RAISE EXCEPTION 'Could not initialize freelancer dispute ledger account';
    END IF;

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

    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES
      (_journal_id, _client_escrow_account_id, _currency_code, _amount, 0, 'Release client escrow liability after dispute'),
      (_journal_id, _freelancer_wallet_account_id, _currency_code, 0, _amount, 'Credit freelancer wallet after dispute');
  ELSE
    UPDATE public.wallets
       SET available = available + _client_refund, updated_at = now()
     WHERE user_id = _contract.client_id
       AND currency::text = _currency_code;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Client wallet is missing for dispute refund';
    END IF;

    UPDATE public.milestones
       SET status = 'refunded', updated_at = now()
     WHERE id = _milestone.id;
    UPDATE public.disputes
       SET status = 'resolved_refund', resolution_note = trim(_resolution_note),
           resolved_by = _user_id, resolved_at = now()
     WHERE id = _dispute.id;

    INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES (_contract.client_id, _contract.id, _milestone.id, 'escrow_refund', _amount, _milestone.currency, 'Dispute resolved in client favor');

    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES (_journal_id, _client_escrow_account_id, _currency_code, _amount, 0, 'Return disputed escrow to client');

    IF coalesce(_refund_client_fee, false) THEN
      INSERT INTO public.trine_ledger_accounts(
        account_code, account_name, account_type, owner_user_id, currency, is_system
      ) VALUES (
        'platform_fee_revenue:' || _currency_code,
        'TRINE platform fee revenue', 'revenue', NULL, _currency_code, true
      )
      ON CONFLICT (account_code) DO NOTHING;

      SELECT id INTO _fee_revenue_account_id
        FROM public.trine_ledger_accounts
       WHERE account_code = 'platform_fee_revenue:' || _currency_code
         AND is_system = true AND currency = _currency_code;
      IF _fee_revenue_account_id IS NULL THEN
        RAISE EXCEPTION 'Could not initialize platform fee ledger account';
      END IF;

      INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
      VALUES (_contract.client_id, _contract.id, _milestone.id, 'commission_refund', _fee, _milestone.currency, '5% client platform fee refunded by dispute resolution');

      INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
      VALUES (_journal_id, _fee_revenue_account_id, _currency_code, _fee, 0, 'Reverse previously recognized client platform fee');
    END IF;

    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES (_journal_id, _client_wallet_account_id, _currency_code, 0, _client_refund, 'Credit client wallet with dispute refund');
  END IF;

  PERFORM public.trine_post_ledger_journal(_journal_id);

  SELECT ms.id INTO _submission_id
    FROM public.milestone_submissions ms
   WHERE ms.milestone_id = _milestone.id
   ORDER BY ms.created_at DESC
   LIMIT 1;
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

REVOKE ALL ON FUNCTION public.resolve_milestone_dispute(uuid, uuid, text, boolean, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_milestone_dispute(uuid, uuid, text, boolean, text)
  TO service_role;
