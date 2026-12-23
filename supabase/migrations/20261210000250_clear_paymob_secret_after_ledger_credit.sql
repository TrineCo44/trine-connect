CREATE OR REPLACE FUNCTION public.complete_paymob_topup(_merchant_order_id text, _paymob_order_id bigint, _transaction_id text, _amount_egp_piasters integer, _currency text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         client_secret = NULL,
         intention_started_at = NULL,
         intention_token = NULL,
         paid_at = now()
   WHERE id = topup.id;

  RETURN true;
END;
$function$
;
REVOKE ALL ON FUNCTION public.complete_paymob_topup(text, bigint, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paymob_topup(text, bigint, text, integer, text) TO service_role;
