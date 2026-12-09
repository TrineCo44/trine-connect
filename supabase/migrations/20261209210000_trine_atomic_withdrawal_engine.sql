-- Atomic, idempotent withdrawal reservation integrated with TRINE's existing wallet and ledger.
-- This records a payout obligation; it does not send money or custody funds.
ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS idempotency_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS withdrawal_requests_user_idempotency_idx
  ON public.withdrawal_requests(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.trine_request_withdrawal(
  _user_id uuid,
  _payout_method_id uuid,
  _amount numeric,
  _currency text,
  _idempotency_key uuid
)
RETURNS TABLE(withdrawal_id uuid, withdrawal_reference text, was_replayed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  existing public.withdrawal_requests%ROWTYPE;
  wallet_row public.wallets%ROWTYPE;
  payout_row public.payout_methods%ROWTYPE;
  profile_verified boolean;
  fee numeric(14,2);
  new_reference text;
  new_withdrawal_id uuid;
  wallet_account_id uuid;
  payout_account_id uuid;
  journal_id uuid;
BEGIN
  IF _user_id IS NULL OR _payout_method_id IS NULL OR _idempotency_key IS NULL THEN
    RAISE EXCEPTION 'Missing withdrawal request details';
  END IF;
  IF _currency <> 'USD' THEN
    RAISE EXCEPTION 'Withdrawals are currently available in USD only';
  END IF;
  IF _amount IS NULL OR _amount < 25 OR _amount > 500 OR round(_amount, 2) <> _amount THEN
    RAISE EXCEPTION 'Withdrawal amount must be between $25 and $500 with no more than two decimals';
  END IF;

  -- Replays return the original request and never debit the wallet twice.
  SELECT * INTO existing
    FROM public.withdrawal_requests
   WHERE user_id = _user_id AND idempotency_key = _idempotency_key;
  IF FOUND THEN
    SELECT * INTO payout_row FROM public.payout_methods
     WHERE id = _payout_method_id AND user_id = _user_id;
    IF existing.amount <> _amount
       OR existing.currency <> _currency
       OR payout_row.id IS NULL
       OR existing.method_type <> payout_row.method_type
       OR existing.account_identifier <> payout_row.account_identifier THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different withdrawal request';
    END IF;
    RETURN QUERY SELECT existing.id, existing.reference, true;
    RETURN;
  END IF;

  SELECT p.id_verified INTO profile_verified
    FROM public.profiles p WHERE p.id = _user_id;
  IF COALESCE(profile_verified, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Identity verification is required before withdrawal';
  END IF;

  SELECT * INTO payout_row
    FROM public.payout_methods
   WHERE id = _payout_method_id AND user_id = _user_id
   FOR SHARE;
  IF NOT FOUND OR payout_row.account_identifier IS NULL OR payout_row.account_identifier = '' THEN
    RAISE EXCEPTION 'Payout method not found or incomplete';
  END IF;
  IF payout_row.method_type::text IN ('card', 'paypal') THEN
    RAISE EXCEPTION 'This payout method is not currently supported';
  END IF;

  SELECT * INTO wallet_row
    FROM public.wallets
   WHERE user_id = _user_id AND currency::text = 'USD'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USD wallet not found';
  END IF;
  -- Re-check after acquiring the wallet row lock. This closes the race where
  -- two identical requests arrive concurrently with the same idempotency key.
  SELECT * INTO existing
    FROM public.withdrawal_requests
   WHERE user_id = _user_id AND idempotency_key = _idempotency_key;
  IF FOUND THEN
    IF existing.amount <> _amount
       OR existing.currency <> _currency
       OR existing.method_type <> payout_row.method_type
       OR existing.account_identifier <> payout_row.account_identifier THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different withdrawal request';
    END IF;
    RETURN QUERY SELECT existing.id, existing.reference, true;
    RETURN;
  END IF;

  PERFORM public.trine_ensure_wallet_opening_balance(
    _user_id, 'USD', wallet_row.available, wallet_row.in_escrow, _user_id
  );
  IF wallet_row.available < _amount THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  fee := round(_amount * 0.05, 2);
  new_reference := 'WD-' || upper(replace(_idempotency_key::text, '-', ''));

  INSERT INTO public.withdrawal_requests(
    user_id, amount, currency, method_type, account_identifier,
    holder_name, bank_name, fee_amount, reference, idempotency_key
  ) VALUES (
    _user_id, _amount, 'USD', payout_row.method_type, payout_row.account_identifier,
    payout_row.holder_name, payout_row.bank_name, fee, new_reference, _idempotency_key
  )
  RETURNING id INTO new_withdrawal_id;

  UPDATE public.wallets
     SET available = available - _amount, updated_at = now()
   WHERE user_id = _user_id AND currency::text = 'USD';

  INSERT INTO public.transactions(user_id, kind, amount, currency, note)
  VALUES (_user_id, 'payout', _amount, 'USD', 'Withdrawal reserved ' || new_reference);

  -- A wallet is a liability owed to the user. Reserving a withdrawal moves that
  -- liability to the payout-payable control account; both sides are journaled.
  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'wallet:' || _user_id::text || ':USD', 'User USD wallet liability',
    'liability', _user_id, 'USD', false
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || _user_id::text || ':USD'
     AND owner_user_id = _user_id AND currency = 'USD';

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'payout_payable:USD', 'Payouts payable', 'liability', NULL, 'USD', true
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO payout_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'payout_payable:USD' AND is_system = true AND currency = 'USD';

  IF wallet_account_id IS NULL OR payout_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize ledger accounts for withdrawal';
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    new_reference, 'withdrawal', new_withdrawal_id::text, 'USD', 'draft',
    'Reserve wallet funds for payout processing', _user_id
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES
    (journal_id, wallet_account_id, 'USD', _amount, 0, 'Reduce user wallet liability'),
    (journal_id, payout_account_id, 'USD', 0, _amount, 'Recognize payout payable');

  PERFORM public.trine_post_ledger_journal(journal_id);

  RETURN QUERY SELECT new_withdrawal_id, new_reference, false;
END;
$$;

REVOKE ALL ON FUNCTION public.trine_request_withdrawal(uuid, uuid, numeric, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trine_request_withdrawal(uuid, uuid, numeric, text, uuid)
  TO service_role;


-- Keep the existing admin review flow, but reverse the ledger atomically when
-- a newly-engineered withdrawal is rejected and its wallet amount is refunded.
CREATE OR REPLACE FUNCTION public.admin_update_withdrawal(
  _withdrawal_id uuid,
  _status public.withdrawal_status,
  _admin_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  request_row public.withdrawal_requests%ROWTYPE;
  original_journal_id uuid;
  wallet_account_id uuid;
  payout_account_id uuid;
  reversal_journal_id uuid;
  wallet_row public.wallets%ROWTYPE;
  clearing_account_id uuid;
  payout_clearing_account_id uuid;
  fee_account_id uuid;
  settlement_journal_id uuid;
  net_amount numeric(14,2);
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Administrator access is required';
  END IF;

  SELECT * INTO request_row
    FROM public.withdrawal_requests
   WHERE id = _withdrawal_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Withdrawal request not found';
  END IF;

  IF request_row.status <> _status AND NOT (
    (request_row.status = 'pending' AND _status IN ('processing', 'completed', 'rejected')) OR
    (request_row.status = 'processing' AND _status IN ('completed', 'rejected'))
  ) THEN
    RAISE EXCEPTION 'This withdrawal status change is not allowed';
  END IF;

  IF request_row.status <> _status AND _status = 'rejected' THEN
    SELECT * INTO wallet_row
      FROM public.wallets
     WHERE user_id = request_row.user_id
       AND currency::text = request_row.currency
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Wallet not found for withdrawal refund';
    END IF;
    PERFORM public.trine_ensure_wallet_opening_balance(
      request_row.user_id, request_row.currency,
      wallet_row.available, wallet_row.in_escrow, request_row.user_id
    );
    UPDATE public.wallets
       SET available = available + request_row.amount, updated_at = now()
     WHERE user_id = request_row.user_id
       AND currency::text = request_row.currency;

    INSERT INTO public.transactions(user_id, kind, amount, currency, note)
    VALUES (
      request_row.user_id, 'deposit', request_row.amount,
      request_row.currency::public.currency_code,
      'Withdrawal ' || COALESCE(request_row.reference, request_row.id::text) || ' rejected — refunded'
    );

    SELECT id INTO original_journal_id
      FROM public.trine_ledger_journals
     WHERE source_type = 'withdrawal'
       AND source_id = request_row.id::text
       AND status = 'posted';

    -- Legacy withdrawals predate the TRINE Pay ledger and have no journal to reverse.
    IF original_journal_id IS NOT NULL THEN
      SELECT id INTO wallet_account_id
        FROM public.trine_ledger_accounts
       WHERE account_code = 'wallet:' || request_row.user_id::text || ':USD'
         AND owner_user_id = request_row.user_id
         AND currency = 'USD';
      SELECT id INTO payout_account_id
        FROM public.trine_ledger_accounts
       WHERE account_code = 'payout_payable:USD'
         AND is_system = true
         AND currency = 'USD';

      IF wallet_account_id IS NULL OR payout_account_id IS NULL THEN
        RAISE EXCEPTION 'Ledger accounts are missing for withdrawal reversal';
      END IF;

      INSERT INTO public.trine_ledger_journals(
        journal_reference, source_type, source_id, currency, status, description, created_by
      ) VALUES (
        'WR-' || replace(request_row.id::text, '-', ''),
        'withdrawal_reversal', request_row.id::text, 'USD', 'draft',
        'Reverse payout payable and restore user wallet liability', auth.uid()
      ) RETURNING id INTO reversal_journal_id;

      INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
      VALUES
        (reversal_journal_id, payout_account_id, 'USD', request_row.amount, 0, 'Remove rejected payout payable'),
        (reversal_journal_id, wallet_account_id, 'USD', 0, request_row.amount, 'Restore user wallet liability');

      PERFORM public.trine_post_ledger_journal(reversal_journal_id);
    ELSE
      -- Legacy withdrawals have no payout-payable journal to reverse. Restore
      -- the wallet liability against the clearly labelled reconciliation
      -- clearing account rather than silently omitting the ledger movement.
      SELECT id INTO wallet_account_id
        FROM public.trine_ledger_accounts
       WHERE account_code = 'wallet:' || request_row.user_id::text || ':USD'
         AND owner_user_id = request_row.user_id AND currency = 'USD';
      SELECT id INTO clearing_account_id
        FROM public.trine_ledger_accounts
       WHERE account_code = 'legacy_opening_clearing:USD'
         AND is_system = true AND currency = 'USD';
      IF wallet_account_id IS NULL OR clearing_account_id IS NULL THEN
        RAISE EXCEPTION 'Ledger clearing accounts are missing for legacy withdrawal refund';
      END IF;
      INSERT INTO public.trine_ledger_journals(
        journal_reference, source_type, source_id, currency, status, description, created_by
      ) VALUES (
        'WR-' || replace(request_row.id::text, '-', ''),
        'withdrawal_legacy_refund', request_row.id::text, 'USD', 'draft',
        'Restore legacy withdrawal to wallet using unreconciled clearing', auth.uid()
      ) RETURNING id INTO reversal_journal_id;
      INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
      VALUES
        (reversal_journal_id, clearing_account_id, 'USD', request_row.amount, 0, 'Legacy withdrawal refund clearing'),
        (reversal_journal_id, wallet_account_id, 'USD', 0, request_row.amount, 'Restore user wallet liability');
      PERFORM public.trine_post_ledger_journal(reversal_journal_id);
    END IF;
  END IF;

  IF request_row.status <> _status AND _status = 'completed' THEN
    net_amount := request_row.amount - COALESCE(request_row.fee_amount, 0);
    IF net_amount <= 0 THEN
      RAISE EXCEPTION 'Withdrawal fee must be less than the requested amount';
    END IF;

    SELECT id INTO original_journal_id
      FROM public.trine_ledger_journals
     WHERE source_type = 'withdrawal'
       AND source_id = request_row.id::text
       AND status = 'posted';

    INSERT INTO public.trine_ledger_accounts(
      account_code, account_name, account_type, owner_user_id, currency, is_system
    ) VALUES
      ('payout_clearing:USD', 'Payout provider clearing — reconcile to provider statement', 'asset', NULL, 'USD', true),
      ('platform_fee_revenue:USD', 'TRINE platform fee revenue', 'revenue', NULL, 'USD', true)
    ON CONFLICT (account_code) DO NOTHING;

    SELECT id INTO payout_clearing_account_id
      FROM public.trine_ledger_accounts
     WHERE account_code = 'payout_clearing:USD' AND is_system = true AND currency = 'USD';
    SELECT id INTO fee_account_id
      FROM public.trine_ledger_accounts
     WHERE account_code = 'platform_fee_revenue:USD' AND is_system = true AND currency = 'USD';

    IF original_journal_id IS NOT NULL THEN
      SELECT id INTO payout_account_id
        FROM public.trine_ledger_accounts
       WHERE account_code = 'payout_payable:USD' AND is_system = true AND currency = 'USD';
      IF payout_account_id IS NULL THEN
        RAISE EXCEPTION 'Payout payable ledger account is missing';
      END IF;
    ELSE
      -- Legacy requests were debited before ledger journaling existed. Use the
      -- unreconciled opening-balance clearing account for this historical payout.
      INSERT INTO public.trine_ledger_accounts(
        account_code, account_name, account_type, owner_user_id, currency, is_system
      ) VALUES (
        'legacy_opening_clearing:USD',
        'Legacy wallet opening balance clearing — unreconciled',
        'asset', NULL, 'USD', true
      )
      ON CONFLICT (account_code) DO NOTHING;
      SELECT id INTO clearing_account_id
        FROM public.trine_ledger_accounts
       WHERE account_code = 'legacy_opening_clearing:USD'
         AND is_system = true AND currency = 'USD';
    END IF;

    IF payout_clearing_account_id IS NULL OR fee_account_id IS NULL
       OR (original_journal_id IS NULL AND clearing_account_id IS NULL) THEN
      RAISE EXCEPTION 'Could not initialize withdrawal settlement ledger accounts';
    END IF;

    INSERT INTO public.trine_ledger_journals(
      journal_reference, source_type, source_id, currency, status, description, created_by
    ) VALUES (
      'WC-' || replace(request_row.id::text, '-', ''),
      'withdrawal_completion', request_row.id::text, 'USD', 'draft',
      'Settle completed payout and recognize the withdrawal processing fee', auth.uid()
    ) RETURNING id INTO settlement_journal_id;

    IF original_journal_id IS NOT NULL THEN
      INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
      VALUES (settlement_journal_id, payout_account_id, 'USD', request_row.amount, 0,
              'Settle reserved payout payable');
    ELSE
      INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
      VALUES (settlement_journal_id, clearing_account_id, 'USD', request_row.amount, 0,
              'Settle legacy withdrawal against unreconciled clearing');
    END IF;

    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES (settlement_journal_id, payout_clearing_account_id, 'USD', 0, net_amount,
            'Net amount paid through approved payout provider');

    IF COALESCE(request_row.fee_amount, 0) > 0 THEN
      INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
      VALUES (settlement_journal_id, fee_account_id, 'USD', 0, request_row.fee_amount,
              'Recognize 5% withdrawal processing fee');
    END IF;

    PERFORM public.trine_post_ledger_journal(settlement_journal_id);
  END IF;

  UPDATE public.withdrawal_requests
     SET status = _status,
         admin_note = COALESCE(_admin_note, admin_note),
         processed_at = CASE WHEN _status = 'pending' THEN NULL ELSE now() END,
         processed_by = auth.uid()
   WHERE id = request_row.id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_withdrawal(uuid, public.withdrawal_status, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_withdrawal(uuid, public.withdrawal_status, text)
  TO authenticated, service_role;


-- Register Paymob as a known provider without enabling new live routing by default.
INSERT INTO public.trine_payment_providers(
  code, display_name, provider_type, environment, enabled, live_approved, capabilities
) VALUES (
  'paymob', 'Paymob Accept', 'card_acquirer', 'sandbox', false, false,
  ARRAY['card_checkout', 'transaction_webhooks']
)
ON CONFLICT (code) DO NOTHING;

-- Credit a Paymob top-up, its wallet transaction, provider event and balanced
-- ledger journal in one database transaction. The server calls this only after
-- validating Paymob's signed transaction-processed callback.
ALTER TABLE public.paymob_topups
  ADD COLUMN IF NOT EXISTS paymob_order_id bigint,
  ADD COLUMN IF NOT EXISTS payment_intent_id uuid
    REFERENCES public.trine_payment_intents(id) ON DELETE RESTRICT;
ALTER TABLE public.paymob_topups
  DROP CONSTRAINT IF EXISTS paymob_topups_status_check;
ALTER TABLE public.paymob_topups
  ADD CONSTRAINT paymob_topups_status_check
  CHECK (status IN ('pending', 'paid', 'failed'));
CREATE UNIQUE INDEX IF NOT EXISTS paymob_topups_paymob_order_id_uidx
  ON public.paymob_topups(paymob_order_id)
  WHERE paymob_order_id IS NOT NULL;

DROP FUNCTION IF EXISTS public.complete_paymob_topup(text, text, integer, text);

CREATE OR REPLACE FUNCTION public.complete_paymob_topup(
  _merchant_order_id text,
  _paymob_order_id bigint,
  _transaction_id text,
  _amount_egp_piasters integer,
  _currency text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  topup public.paymob_topups%ROWTYPE;
  wallet_account_id uuid;
  clearing_account_id uuid;
  journal_id uuid;
  journal_reference text;
  wallet_row public.wallets%ROWTYPE;
  inserted_event_count integer;
BEGIN
  IF _merchant_order_id IS NULL OR _paymob_order_id IS NULL
     OR _transaction_id IS NULL OR _transaction_id = ''
     OR _amount_egp_piasters IS NULL OR _amount_egp_piasters <= 0
     OR upper(_currency) <> 'EGP' THEN
    RAISE EXCEPTION 'Invalid Paymob top-up callback data';
  END IF;

  SELECT * INTO topup
    FROM public.paymob_topups
   WHERE merchant_order_id = _merchant_order_id
     AND paymob_order_id = _paymob_order_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown Paymob order reference';
  END IF;

  IF topup.status = 'paid' THEN
    IF topup.paymob_transaction_id = _transaction_id THEN
      RETURN false;
    END IF;
    RAISE EXCEPTION 'Top-up was already completed by another transaction';
  END IF;
  IF topup.payment_intent_id IS NULL THEN
    RAISE EXCEPTION 'Top-up is missing its TRINE payment intent';
  END IF;

  IF _amount_egp_piasters <> topup.amount_egp_piasters THEN
    RAISE EXCEPTION 'Paymob amount does not match the pending top-up';
  END IF;

  UPDATE public.trine_payment_intents
     SET status = 'succeeded',
         provider_metadata = provider_metadata || jsonb_build_object('paymob_transaction_id', _transaction_id),
         updated_at = now()
   WHERE id = topup.payment_intent_id
     AND status IN ('created','requires_action','processing','failed');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TRINE payment intent is not eligible for completion';
  END IF;

  INSERT INTO public.trine_payment_events(
    provider_code, payment_intent_id, provider_event_id, event_type, signature_verified,
    payload, processing_status, processed_at
  ) VALUES (
    'paymob', topup.payment_intent_id, _transaction_id, 'transaction_processed', true,
    jsonb_build_object(
      'merchant_order_id', _merchant_order_id,
      'paymob_order_id', _paymob_order_id,
      'amount_egp_piasters', _amount_egp_piasters,
      'currency', 'EGP',
      'outcome', 'succeeded'
    ),
    'processed', now()
  )
  ON CONFLICT (provider_code, provider_event_id) DO NOTHING;
  GET DIAGNOSTICS inserted_event_count = ROW_COUNT;
  IF inserted_event_count <> 1 THEN
    RAISE EXCEPTION 'Paymob provider event was already consumed';
  END IF;

  SELECT * INTO wallet_row
    FROM public.wallets
   WHERE user_id = topup.user_id AND currency::text = 'USD'
   FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.wallets(user_id, currency, available, in_escrow)
    VALUES (topup.user_id, 'USD', 0, 0)
    ON CONFLICT (user_id, currency) DO NOTHING;
    SELECT * INTO wallet_row
      FROM public.wallets
     WHERE user_id = topup.user_id AND currency::text = 'USD'
     FOR UPDATE;
  END IF;
  PERFORM public.trine_ensure_wallet_opening_balance(
    topup.user_id, 'USD', wallet_row.available, wallet_row.in_escrow, topup.user_id
  );
  UPDATE public.wallets
     SET available = available + topup.amount_usd, updated_at = now()
   WHERE user_id = topup.user_id AND currency::text = 'USD';

  INSERT INTO public.transactions(user_id, kind, amount, currency, note)
  VALUES (
    topup.user_id, 'deposit', topup.amount_usd, 'USD',
    format('Paymob top-up %s (%s EGP)', _transaction_id,
      to_char(_amount_egp_piasters / 100.0, 'FM999999990.00'))
  );

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'wallet:' || topup.user_id::text || ':USD', 'User USD wallet liability',
    'liability', topup.user_id, 'USD', false
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || topup.user_id::text || ':USD'
     AND owner_user_id = topup.user_id AND currency = 'USD';

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'processor_clearing:USD', 'Payment processor clearing receivable',
    'asset', NULL, 'USD', true
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO clearing_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'processor_clearing:USD'
     AND is_system = true AND currency = 'USD';

  IF wallet_account_id IS NULL OR clearing_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize ledger accounts for Paymob top-up';
  END IF;

  journal_reference := 'PM-' || topup.merchant_order_id;
  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, payment_intent_id,
    currency, status, description, created_by
  ) VALUES (
    journal_reference, 'paymob_topup', topup.id::text, topup.payment_intent_id,
    'USD', 'draft', 'Recognize Paymob processor receivable and user wallet liability', topup.user_id
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES
    (journal_id, clearing_account_id, 'USD', topup.amount_usd, 0, 'Paymob clearing receivable'),
    (journal_id, wallet_account_id, 'USD', 0, topup.amount_usd, 'Credit user wallet liability');

  PERFORM public.trine_post_ledger_journal(journal_id);

  UPDATE public.paymob_topups
     SET status = 'paid',
         paymob_transaction_id = _transaction_id,
         paid_at = now()
   WHERE id = topup.id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_paymob_topup(text, bigint, text, integer, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paymob_topup(text, bigint, text, integer, text)
  TO service_role;


-- Atomically fund a milestone from the client's wallet. The client fee is
-- debited with the principal, and all wallet + transaction + ledger writes
-- commit or roll back together.
CREATE OR REPLACE FUNCTION public.trine_fund_milestone(
  _milestone_id uuid,
  _actor_id uuid
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  milestone_row public.milestones%ROWTYPE;
  contract_row public.contracts%ROWTYPE;
  target_contract_id uuid;
  wallet_row public.wallets%ROWTYPE;
  fee_amount numeric(14,2);
  total_charge numeric(14,2);
  currency_code text;
  wallet_account_id uuid;
  escrow_account_id uuid;
  fee_account_id uuid;
  journal_id uuid;
BEGIN
  IF _milestone_id IS NULL OR _actor_id IS NULL THEN
    RAISE EXCEPTION 'Milestone and actor are required';
  END IF;

  SELECT m.contract_id INTO target_contract_id
    FROM public.milestones m
   WHERE m.id = _milestone_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Milestone not found';
  END IF;
  SELECT * INTO contract_row
    FROM public.contracts
   WHERE id = target_contract_id
   FOR UPDATE;
  IF NOT FOUND OR contract_row.status <> 'active' THEN
    RAISE EXCEPTION 'Only active contracts can be funded';
  END IF;
  SELECT * INTO milestone_row
    FROM public.milestones
   WHERE id = _milestone_id
   FOR UPDATE;
  IF NOT FOUND OR milestone_row.contract_id <> contract_row.id THEN
    RAISE EXCEPTION 'Milestone contract changed; retry the request';
  END IF;
  IF contract_row.client_id <> _actor_id THEN
    RAISE EXCEPTION 'Only the client can fund this milestone';
  END IF;
  IF milestone_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Milestone is no longer pending';
  END IF;

  currency_code := milestone_row.currency::text;
  fee_amount := round(milestone_row.amount * 0.05, 2);
  total_charge := milestone_row.amount + fee_amount;

  SELECT * INTO wallet_row
    FROM public.wallets
   WHERE user_id = contract_row.client_id
     AND currency::text = currency_code
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client wallet not found';
  END IF;
  PERFORM public.trine_ensure_wallet_opening_balance(
    contract_row.client_id, currency_code,
    wallet_row.available, wallet_row.in_escrow, _actor_id
  );
  IF wallet_row.available < total_charge THEN
    RAISE EXCEPTION 'Insufficient wallet balance to fund milestone and client fee';
  END IF;

  UPDATE public.wallets
     SET available = available - total_charge,
         in_escrow = in_escrow + milestone_row.amount,
         updated_at = now()
   WHERE user_id = contract_row.client_id
     AND currency::text = currency_code;

  UPDATE public.milestones
     SET status = 'funded', updated_at = now()
   WHERE id = milestone_row.id;

  INSERT INTO public.transactions(user_id, contract_id, milestone_id, kind, amount, currency, note)
  VALUES
    (contract_row.client_id, contract_row.id, milestone_row.id, 'escrow_fund',
      milestone_row.amount, milestone_row.currency, 'Milestone funded into escrow'),
    (contract_row.client_id, contract_row.id, milestone_row.id, 'commission_client',
      fee_amount, milestone_row.currency, '5% client platform fee');

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'wallet:' || contract_row.client_id::text || ':' || currency_code,
    'User available wallet liability', 'liability', contract_row.client_id, currency_code, false
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || contract_row.client_id::text || ':' || currency_code
     AND owner_user_id = contract_row.client_id AND currency = currency_code;

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'escrow:' || contract_row.client_id::text || ':' || currency_code,
    'Client escrow liability', 'liability', contract_row.client_id, currency_code, false
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO escrow_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'escrow:' || contract_row.client_id::text || ':' || currency_code
     AND owner_user_id = contract_row.client_id AND currency = currency_code;

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'platform_fee_revenue:' || currency_code,
    'TRINE platform fee revenue', 'revenue', NULL, currency_code, true
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO fee_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'platform_fee_revenue:' || currency_code
     AND is_system = true AND currency = currency_code;

  IF wallet_account_id IS NULL OR escrow_account_id IS NULL OR fee_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize milestone funding ledger accounts';
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    'MF-' || replace(milestone_row.id::text, '-', ''),
    'milestone_fund', milestone_row.id::text, currency_code, 'draft',
    'Move client wallet funds into escrow and recognize platform fee', _actor_id
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES
    (journal_id, wallet_account_id, currency_code, total_charge, 0, 'Debit client available wallet'),
    (journal_id, escrow_account_id, currency_code, 0, milestone_row.amount, 'Recognize funded escrow liability'),
    (journal_id, fee_account_id, currency_code, 0, fee_amount, 'Recognize 5% client platform fee');

  PERFORM public.trine_post_ledger_journal(journal_id);
  RETURN total_charge;
END;
$$;

REVOKE ALL ON FUNCTION public.trine_fund_milestone(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trine_fund_milestone(uuid, uuid) TO service_role;

-- Release funded escrow to the freelancer only after the client approves
-- delivery. Wallet balances, milestone status, transaction history and ledger
-- are updated atomically and retries cannot pay the milestone twice.
CREATE OR REPLACE FUNCTION public.trine_release_milestone(
  _milestone_id uuid,
  _actor_id uuid
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  milestone_row public.milestones%ROWTYPE;
  contract_row public.contracts%ROWTYPE;
  target_contract_id uuid;
  client_wallet public.wallets%ROWTYPE;
  freelancer_wallet public.wallets%ROWTYPE;
  currency_code text;
  escrow_account_id uuid;
  freelancer_account_id uuid;
  journal_id uuid;
BEGIN
  IF _milestone_id IS NULL OR _actor_id IS NULL THEN
    RAISE EXCEPTION 'Milestone and actor are required';
  END IF;

  SELECT m.contract_id INTO target_contract_id
    FROM public.milestones m
   WHERE m.id = _milestone_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Milestone not found';
  END IF;
  SELECT * INTO contract_row
    FROM public.contracts
   WHERE id = target_contract_id
   FOR UPDATE;
  IF NOT FOUND OR contract_row.status <> 'active' THEN
    RAISE EXCEPTION 'Only active contracts can release milestone funds';
  END IF;
  SELECT * INTO milestone_row
    FROM public.milestones
   WHERE id = _milestone_id
   FOR UPDATE;
  IF NOT FOUND OR milestone_row.contract_id <> contract_row.id THEN
    RAISE EXCEPTION 'Milestone contract changed; retry the request';
  END IF;
  IF contract_row.client_id <> _actor_id THEN
    RAISE EXCEPTION 'Only the client can approve and release this milestone';
  END IF;
  IF milestone_row.status <> 'submitted' THEN
    RAISE EXCEPTION 'Only submitted milestones can be released';
  END IF;

  currency_code := milestone_row.currency::text;
  -- Lock both wallet rows in stable user-id order to avoid cross-contract deadlocks.
  PERFORM 1
    FROM public.wallets
   WHERE user_id IN (contract_row.client_id, contract_row.freelancer_id)
     AND currency::text = currency_code
   ORDER BY user_id
   FOR UPDATE;
  SELECT * INTO client_wallet
    FROM public.wallets
   WHERE user_id = contract_row.client_id
     AND currency::text = currency_code;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client wallet not found';
  END IF;
  SELECT * INTO freelancer_wallet
    FROM public.wallets
   WHERE user_id = contract_row.freelancer_id
     AND currency::text = currency_code;
  PERFORM public.trine_ensure_wallet_opening_balance(
    contract_row.client_id, currency_code,
    client_wallet.available, client_wallet.in_escrow, _actor_id
  );
  PERFORM public.trine_ensure_wallet_opening_balance(
    contract_row.freelancer_id, currency_code,
    COALESCE(freelancer_wallet.available, 0),
    COALESCE(freelancer_wallet.in_escrow, 0), _actor_id
  );
  IF client_wallet.in_escrow < milestone_row.amount THEN
    RAISE EXCEPTION 'Client escrow balance is insufficient for this release';
  END IF;

  UPDATE public.wallets
     SET in_escrow = in_escrow - milestone_row.amount,
         updated_at = now()
   WHERE user_id = contract_row.client_id
     AND currency::text = currency_code;

  INSERT INTO public.wallets(user_id, currency, available, in_escrow)
  VALUES (contract_row.freelancer_id, milestone_row.currency, milestone_row.amount, 0)
  ON CONFLICT (user_id, currency)
  DO UPDATE SET
    available = public.wallets.available + EXCLUDED.available,
    updated_at = now();

  UPDATE public.milestones
     SET status = 'released',
         approved_at = now(),
         released_at = now(),
         updated_at = now()
   WHERE id = milestone_row.id;

  INSERT INTO public.transactions(user_id, contract_id, milestone_id, kind, amount, currency, note)
  VALUES
    (contract_row.freelancer_id, contract_row.id, milestone_row.id, 'escrow_release',
      milestone_row.amount, milestone_row.currency, 'Milestone released to freelancer'),
    (contract_row.freelancer_id, contract_row.id, milestone_row.id, 'commission_freelancer',
      0, milestone_row.currency, '0% freelancer platform commission');

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'escrow:' || contract_row.client_id::text || ':' || currency_code,
    'Client escrow liability', 'liability', contract_row.client_id, currency_code, false
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO escrow_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'escrow:' || contract_row.client_id::text || ':' || currency_code
     AND owner_user_id = contract_row.client_id AND currency = currency_code;

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'wallet:' || contract_row.freelancer_id::text || ':' || currency_code,
    'User available wallet liability', 'liability', contract_row.freelancer_id, currency_code, false
  )
  ON CONFLICT (account_code) DO NOTHING;
  SELECT id INTO freelancer_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || contract_row.freelancer_id::text || ':' || currency_code
     AND owner_user_id = contract_row.freelancer_id AND currency = currency_code;

  IF escrow_account_id IS NULL OR freelancer_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize milestone release ledger accounts';
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    'MR-' || replace(milestone_row.id::text, '-', ''),
    'milestone_release', milestone_row.id::text, currency_code, 'draft',
    'Transfer escrow liability to freelancer wallet liability', _actor_id
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES
    (journal_id, escrow_account_id, currency_code, milestone_row.amount, 0, 'Release client escrow liability'),
    (journal_id, freelancer_account_id, currency_code, 0, milestone_row.amount, 'Credit freelancer wallet liability');

  PERFORM public.trine_post_ledger_journal(journal_id);
  RETURN milestone_row.amount;
END;
$$;

REVOKE ALL ON FUNCTION public.trine_release_milestone(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trine_release_milestone(uuid, uuid) TO service_role;


-- Scheduled auto-release must use the same atomic escrow + ledger path as a
-- manual approval and must preserve the current 0% freelancer platform fee.
CREATE OR REPLACE FUNCTION public.auto_release_submitted_milestones()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  candidate record;
  latest_submission_id uuid;
  released_count integer := 0;
BEGIN
  FOR candidate IN
    SELECT m.id, m.contract_id, m.title, c.client_id, c.freelancer_id
      FROM public.milestones m
      JOIN public.contracts c ON c.id = m.contract_id
     WHERE m.status = 'submitted'
       AND m.submitted_at <= now() - interval '14 days'
     ORDER BY m.submitted_at
  LOOP
    BEGIN
      -- The release RPC owns lock ordering and idempotency for both manual
      -- and scheduled approvals. It pays the freelancer the full milestone.
      PERFORM public.trine_release_milestone(candidate.id, candidate.client_id);
      released_count := released_count + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Could not auto-release milestone %: %', candidate.id, SQLERRM;
      CONTINUE;
    END;

    -- Non-financial follow-up must never undo a completed release.
    BEGIN
      SELECT ms.id INTO latest_submission_id
        FROM public.milestone_submissions ms
       WHERE ms.milestone_id = candidate.id
       ORDER BY ms.created_at DESC
       LIMIT 1;
      IF latest_submission_id IS NOT NULL THEN
        UPDATE public.milestone_submissions
           SET status = 'approved', reviewed_at = now()
         WHERE id = latest_submission_id;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Could not update submission for milestone %: %', candidate.id, SQLERRM;
    END;

    BEGIN
      PERFORM public.notify_user(
        candidate.freelancer_id, 'milestone_released',
        'Milestone auto-released — payment released',
        candidate.title, format('/contracts/%s', candidate.contract_id)
      );
      PERFORM public.notify_user(
        candidate.client_id, 'milestone_released',
        'Milestone auto-released',
        format('%s was released after 14 days without a review', candidate.title),
        format('/contracts/%s', candidate.contract_id)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Could not send auto-release notifications for milestone %: %', candidate.id, SQLERRM;
    END;
  END LOOP;

  RETURN released_count;
END;
$$;

REVOKE ALL ON FUNCTION public.auto_release_submitted_milestones()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_release_submitted_milestones() TO service_role;


-- Mutual cancellation refunds funded/submitted milestones with balanced ledger
-- reversals. This keeps the existing two-party approval rules and cancellation
-- notifications while making every wallet movement atomic.
CREATE OR REPLACE FUNCTION public.complete_mutual_contract_cancellation(
  _cancellation_id uuid,
  _actor_id uuid
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  cancellation_row public.contract_cancellation_requests%ROWTYPE;
  contract_row public.contracts%ROWTYPE;
  refundable numeric(14,2) := 0;
  milestone_row record;
  wallet_row public.wallets%ROWTYPE;
  wallet_account_id uuid;
  escrow_account_id uuid;
  journal_id uuid;
  currency_code text;
BEGIN
  SELECT * INTO cancellation_row
    FROM public.contract_cancellation_requests
   WHERE id = _cancellation_id
   FOR UPDATE;
  IF NOT FOUND OR cancellation_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Cancellation request is no longer pending';
  END IF;

  SELECT * INTO contract_row
    FROM public.contracts
   WHERE id = cancellation_row.contract_id
   FOR UPDATE;
  IF NOT FOUND OR contract_row.status <> 'active' THEN
    RAISE EXCEPTION 'Only active contracts can be cancelled';
  END IF;
  IF _actor_id IS NULL
     OR _actor_id = cancellation_row.requested_by
     OR _actor_id NOT IN (contract_row.client_id, contract_row.freelancer_id) THEN
    RAISE EXCEPTION 'Cancellation must be accepted by the other contract party';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.milestones
     WHERE contract_id = contract_row.id AND status = 'disputed'
  ) THEN
    RAISE EXCEPTION 'Resolve disputed milestones before cancelling the contract';
  END IF;

  SELECT COALESCE(sum(amount), 0) INTO refundable
    FROM public.milestones
   WHERE contract_id = contract_row.id
     AND status IN ('funded', 'submitted');

  FOR milestone_row IN
    SELECT id, amount, currency
      FROM public.milestones
     WHERE contract_id = contract_row.id
       AND status IN ('funded', 'submitted')
     ORDER BY id
     FOR UPDATE
  LOOP
    currency_code := milestone_row.currency::text;

    SELECT * INTO wallet_row
      FROM public.wallets
     WHERE user_id = contract_row.client_id
       AND currency::text = currency_code
     FOR UPDATE;
    IF NOT FOUND OR wallet_row.in_escrow < milestone_row.amount THEN
      RAISE EXCEPTION 'Cannot refund milestone %: client escrow balance is insufficient', milestone_row.id;
    END IF;
    PERFORM public.trine_ensure_wallet_opening_balance(
      contract_row.client_id, currency_code,
      wallet_row.available, wallet_row.in_escrow, _actor_id
    );
    UPDATE public.wallets
       SET in_escrow = in_escrow - milestone_row.amount,
           available = available + milestone_row.amount,
           updated_at = now()
     WHERE user_id = contract_row.client_id
       AND currency::text = currency_code;

    UPDATE public.milestones
       SET status = 'refunded', updated_at = now()
     WHERE id = milestone_row.id;

    INSERT INTO public.transactions(user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES (
      contract_row.client_id, contract_row.id, milestone_row.id,
      'escrow_refund', milestone_row.amount, milestone_row.currency,
      'Mutual contract cancellation'
    );

    INSERT INTO public.trine_ledger_accounts(
      account_code, account_name, account_type, owner_user_id, currency, is_system
    ) VALUES (
      'escrow:' || contract_row.client_id::text || ':' || currency_code,
      'Client escrow liability', 'liability', contract_row.client_id, currency_code, false
    )
    ON CONFLICT (account_code) DO NOTHING;
    SELECT id INTO escrow_account_id
      FROM public.trine_ledger_accounts
     WHERE account_code = 'escrow:' || contract_row.client_id::text || ':' || currency_code
       AND owner_user_id = contract_row.client_id AND currency = currency_code;

    INSERT INTO public.trine_ledger_accounts(
      account_code, account_name, account_type, owner_user_id, currency, is_system
    ) VALUES (
      'wallet:' || contract_row.client_id::text || ':' || currency_code,
      'User available wallet liability', 'liability', contract_row.client_id, currency_code, false
    )
    ON CONFLICT (account_code) DO NOTHING;
    SELECT id INTO wallet_account_id
      FROM public.trine_ledger_accounts
     WHERE account_code = 'wallet:' || contract_row.client_id::text || ':' || currency_code
       AND owner_user_id = contract_row.client_id AND currency = currency_code;

    IF escrow_account_id IS NULL OR wallet_account_id IS NULL THEN
      RAISE EXCEPTION 'Could not initialize cancellation refund ledger accounts';
    END IF;

    INSERT INTO public.trine_ledger_journals(
      journal_reference, source_type, source_id, currency, status, description, created_by
    ) VALUES (
      'MC-' || replace(milestone_row.id::text, '-', ''),
      'milestone_refund', milestone_row.id::text, currency_code, 'draft',
      'Return unused milestone escrow after mutual cancellation', _actor_id
    ) RETURNING id INTO journal_id;

    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES
      (journal_id, escrow_account_id, currency_code, milestone_row.amount, 0, 'Release client escrow liability'),
      (journal_id, wallet_account_id, currency_code, 0, milestone_row.amount, 'Restore client available wallet liability');

    PERFORM public.trine_post_ledger_journal(journal_id);
  END LOOP;

  UPDATE public.contracts
     SET status = 'cancelled', updated_at = now()
   WHERE id = contract_row.id;
  UPDATE public.contract_cancellation_requests
     SET status = 'confirmed', responded_by = _actor_id, responded_at = now()
   WHERE id = cancellation_row.id;

  PERFORM public.notify_user(
    contract_row.client_id, 'system', 'Contract cancelled by mutual agreement',
    format('Unspent escrow of %s was returned to your wallet', refundable),
    format('/contracts/%s', contract_row.id)
  );
  PERFORM public.notify_user(
    contract_row.freelancer_id, 'system', 'Contract cancelled by mutual agreement',
    cancellation_row.reason, format('/contracts/%s', contract_row.id)
  );

  RETURN refundable;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_mutual_contract_cancellation(uuid, uuid)
  TO service_role;


-- One-time opening-balance bootstrap for wallets created before the ledger.
-- The offset is explicitly an unreconciled clearing asset, not proof of custody
-- or available cash; finance must reconcile it against provider statements.
CREATE OR REPLACE FUNCTION public.trine_ensure_wallet_opening_balance(
  _user_id uuid,
  _currency text,
  _available numeric,
  _in_escrow numeric,
  _created_by uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  wallet_account_id uuid;
  escrow_account_id uuid;
  clearing_account_id uuid;
  journal_id uuid;
  opening_total numeric(14,2);
BEGIN
  IF _user_id IS NULL OR _created_by IS NULL
     OR _currency !~ '^[A-Z]{3}$'
     OR COALESCE(_available, 0) < 0
     OR COALESCE(_in_escrow, 0) < 0 THEN
    RAISE EXCEPTION 'Invalid wallet opening balance';
  END IF;

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES
    ('wallet:' || _user_id::text || ':' || _currency,
     'User available wallet liability', 'liability', _user_id, _currency, false),
    ('escrow:' || _user_id::text || ':' || _currency,
     'User escrow liability', 'liability', _user_id, _currency, false)
  ON CONFLICT (account_code) DO NOTHING;

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'legacy_opening_clearing:' || _currency,
    'Legacy wallet opening balance clearing — unreconciled',
    'asset', NULL, _currency, true
  )
  ON CONFLICT (account_code) DO NOTHING;

  SELECT id INTO wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || _user_id::text || ':' || _currency
     AND owner_user_id = _user_id AND currency = _currency;
  SELECT id INTO escrow_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'escrow:' || _user_id::text || ':' || _currency
     AND owner_user_id = _user_id AND currency = _currency;
  SELECT id INTO clearing_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'legacy_opening_clearing:' || _currency
     AND is_system = true AND currency = _currency;

  IF wallet_account_id IS NULL OR escrow_account_id IS NULL OR clearing_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize wallet opening ledger accounts';
  END IF;

  -- Any existing entry means this wallet already has a ledger history. Do not
  -- add a second opening balance over transactions already recorded.
  IF EXISTS (
    SELECT 1 FROM public.trine_ledger_entries
     WHERE account_id IN (wallet_account_id, escrow_account_id)
  ) THEN
    RETURN;
  END IF;

  opening_total := COALESCE(_available, 0) + COALESCE(_in_escrow, 0);
  IF opening_total <= 0 THEN
    RETURN;
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    'OB-' || replace(_user_id::text, '-', '') || '-' || _currency,
    'wallet_opening_balance', _user_id::text || ':' || _currency,
    _currency, 'draft',
    'Legacy wallet balance bootstrap; clearing account requires reconciliation',
    _created_by
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES (journal_id, clearing_account_id, _currency, opening_total, 0,
          'Unreconciled legacy opening balance offset');

  IF COALESCE(_available, 0) > 0 THEN
    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES (journal_id, wallet_account_id, _currency, 0, _available,
            'Opening available wallet liability');
  END IF;
  IF COALESCE(_in_escrow, 0) > 0 THEN
    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES (journal_id, escrow_account_id, _currency, 0, _in_escrow,
            'Opening escrow wallet liability');
  END IF;

  PERFORM public.trine_post_ledger_journal(journal_id);
END;
$$;

REVOKE ALL ON FUNCTION public.trine_ensure_wallet_opening_balance(uuid, text, numeric, numeric, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trine_ensure_wallet_opening_balance(uuid, text, numeric, numeric, uuid)
  TO service_role;


-- Record a final failed Paymob attempt without changing any wallet balance.
-- A later successful attempt on the same intention may still complete it.
CREATE OR REPLACE FUNCTION public.fail_paymob_topup(
  _merchant_order_id text,
  _paymob_order_id bigint,
  _transaction_id text,
  _amount_egp_piasters integer,
  _currency text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  topup public.paymob_topups%ROWTYPE;
  inserted_event_count integer;
BEGIN
  IF _merchant_order_id IS NULL OR _paymob_order_id IS NULL
     OR _transaction_id IS NULL OR _transaction_id = ''
     OR _amount_egp_piasters IS NULL OR _amount_egp_piasters <= 0
     OR upper(_currency) <> 'EGP' THEN
    RAISE EXCEPTION 'Invalid failed Paymob callback data';
  END IF;

  SELECT * INTO topup
    FROM public.paymob_topups
   WHERE merchant_order_id = _merchant_order_id
     AND paymob_order_id = _paymob_order_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown Paymob order reference';
  END IF;
  IF topup.status = 'paid' THEN
    RETURN false;
  END IF;
  IF topup.payment_intent_id IS NULL THEN
    RAISE EXCEPTION 'Top-up is missing its TRINE payment intent';
  END IF;
  IF _amount_egp_piasters <> topup.amount_egp_piasters THEN
    RAISE EXCEPTION 'Paymob amount does not match the pending top-up';
  END IF;

  INSERT INTO public.trine_payment_events(
    provider_code, payment_intent_id, provider_event_id, event_type,
    signature_verified, payload, processing_status, processed_at
  ) VALUES (
    'paymob', topup.payment_intent_id, _transaction_id, 'transaction_failed',
    true,
    jsonb_build_object(
      'merchant_order_id', _merchant_order_id,
      'paymob_order_id', _paymob_order_id,
      'amount_egp_piasters', _amount_egp_piasters,
      'currency', 'EGP',
      'outcome', 'failed'
    ),
    'processed', now()
  )
  ON CONFLICT (provider_code, provider_event_id) DO NOTHING;
  GET DIAGNOSTICS inserted_event_count = ROW_COUNT;
  IF inserted_event_count <> 1 THEN
    RETURN false;
  END IF;

  UPDATE public.paymob_topups
     SET status = 'failed'
   WHERE id = topup.id AND status <> 'paid';

  UPDATE public.trine_payment_intents
     SET status = 'failed',
         failure_code = 'paymob_payment_failed',
         failure_message = 'Paymob reported an unsuccessful payment attempt.',
         provider_metadata = provider_metadata || jsonb_build_object('last_failed_transaction_id', _transaction_id),
         updated_at = now()
   WHERE id = topup.payment_intent_id
     AND status IN ('created','requires_action','processing','failed');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TRINE payment intent is not eligible for failure update';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.fail_paymob_topup(text, bigint, text, integer, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_paymob_topup(text, bigint, text, integer, text)
  TO service_role;
