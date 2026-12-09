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
