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
SET search_path = public, pg_temp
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

  IF wallet_row.available < _amount THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  fee := round(_amount * 0.05, 2);
  new_reference := 'WD-' || upper(substr(replace(_idempotency_key::text, '-', ''), 1, 20));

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
SET search_path = public, pg_temp
AS $$
DECLARE
  request_row public.withdrawal_requests%ROWTYPE;
  original_journal_id uuid;
  wallet_account_id uuid;
  payout_account_id uuid;
  reversal_journal_id uuid;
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
    UPDATE public.wallets
       SET available = available + request_row.amount, updated_at = now()
     WHERE user_id = request_row.user_id
       AND currency::text = request_row.currency;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Wallet not found for withdrawal refund';
    END IF;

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
    END IF;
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
CREATE OR REPLACE FUNCTION public.complete_paymob_topup(
  _merchant_order_id text,
  _transaction_id text,
  _amount_egp_piasters integer,
  _currency text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  topup public.paymob_topups%ROWTYPE;
  wallet_account_id uuid;
  clearing_account_id uuid;
  journal_id uuid;
  journal_reference text;
BEGIN
  IF _merchant_order_id IS NULL OR _transaction_id IS NULL OR _transaction_id = ''
     OR _amount_egp_piasters IS NULL OR _amount_egp_piasters <= 0
     OR upper(_currency) <> 'EGP' THEN
    RAISE EXCEPTION 'Invalid Paymob top-up callback data';
  END IF;

  SELECT * INTO topup
    FROM public.paymob_topups
   WHERE merchant_order_id = _merchant_order_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown top-up reference';
  END IF;

  IF topup.status = 'paid' THEN
    IF topup.paymob_transaction_id = _transaction_id THEN
      RETURN false;
    END IF;
    RAISE EXCEPTION 'Top-up was already completed by another transaction';
  END IF;

  IF _amount_egp_piasters <> topup.amount_egp_piasters THEN
    RAISE EXCEPTION 'Paymob amount does not match the pending top-up';
  END IF;

  INSERT INTO public.trine_payment_events(
    provider_code, provider_event_id, event_type, signature_verified,
    payload, processing_status, processed_at
  ) VALUES (
    'paymob', _transaction_id, 'transaction_processed', true,
    jsonb_build_object(
      'merchant_order_id', _merchant_order_id,
      'amount_egp_piasters', _amount_egp_piasters,
      'currency', 'EGP',
      'outcome', 'succeeded'
    ),
    'processed', now()
  )
  ON CONFLICT (provider_code, provider_event_id) DO NOTHING;

  INSERT INTO public.wallets(user_id, currency, available, in_escrow)
  VALUES (topup.user_id, 'USD', topup.amount_usd, 0)
  ON CONFLICT (user_id, currency)
  DO UPDATE SET
    available = public.wallets.available + EXCLUDED.available,
    updated_at = now();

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
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    journal_reference, 'paymob_topup', topup.id::text, 'USD', 'draft',
    'Recognize Paymob processor receivable and user wallet liability', topup.user_id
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

REVOKE ALL ON FUNCTION public.complete_paymob_topup(text, text, integer, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paymob_topup(text, text, integer, text)
  TO service_role;
