-- Extend the atomic TRINE Pay ledger to service-package orders and design contests.
-- Client funding is charged 5%; freelancers receive 100% of released milestone/prize amounts.

CREATE OR REPLACE FUNCTION public.create_gig_order(
  _client_id uuid,
  _gig_id uuid,
  _tier text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  gig_row public.freelancer_gigs%ROWTYPE;
  package_data jsonb;
  price numeric(12,2);
  delivery_days integer;
  revisions_count integer;
  package_description text;
  client_fee numeric(12,2);
  job_id uuid;
  contract_id uuid;
  milestone_id uuid;
  order_id uuid;
BEGIN
  IF _tier NOT IN ('basic','standard','premium') THEN
    RAISE EXCEPTION 'Invalid package tier';
  END IF;
  IF NOT public.has_role(_client_id, 'client') THEN
    RAISE EXCEPTION 'Client account required';
  END IF;
  SELECT * INTO gig_row
    FROM public.freelancer_gigs
   WHERE id = _gig_id AND is_active
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This service is no longer available';
  END IF;
  IF gig_row.freelancer_id = _client_id THEN
    RAISE EXCEPTION 'You cannot buy your own service';
  END IF;
  IF NOT public.has_role(gig_row.freelancer_id, 'freelancer') THEN
    RAISE EXCEPTION 'This seller no longer has an active freelancer account';
  END IF;
  IF COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = _client_id), false)
     OR COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = gig_row.freelancer_id), false) THEN
    RAISE EXCEPTION 'This account is frozen';
  END IF;

  package_data := gig_row.packages -> _tier;
  IF package_data IS NULL OR NOT (package_data ? 'price') OR NOT (package_data ? 'delivery_days') THEN
    RAISE EXCEPTION 'Selected package is incomplete';
  END IF;
  price := (package_data->>'price')::numeric;
  delivery_days := (package_data->>'delivery_days')::integer;
  revisions_count := COALESCE((package_data->>'revisions')::integer, 1);
  package_description := COALESCE(package_data->>'description', '');
  IF price < 5 OR price > 100000 OR delivery_days < 1 OR delivery_days > 365
     OR revisions_count < 0 OR revisions_count > 20 THEN
    RAISE EXCEPTION 'Invalid package details';
  END IF;
  client_fee := round(price * 0.05, 2);

  INSERT INTO public.jobs(
    client_id, title, description, category, skills_required, budget_type,
    budget_min, budget_max, currency, deadline, status
  ) VALUES (
    _client_id, gig_row.title,
    gig_row.description || E'\n\nPackage: ' || _tier || E'\n' || package_description,
    gig_row.category, ARRAY[]::text[], 'fixed', price, price, 'USD',
    current_date + delivery_days, 'in_progress'
  ) RETURNING id INTO job_id;

  INSERT INTO public.contracts(job_id, client_id, freelancer_id, total_amount, currency, terms)
  VALUES (
    job_id, _client_id, gig_row.freelancer_id, price, 'USD',
    'Direct package purchase (' || _tier || '). Delivery in ' || delivery_days ||
    ' days. ' || revisions_count || ' revisions included. ' || package_description
  ) RETURNING id INTO contract_id;

  INSERT INTO public.milestones(
    contract_id, title, description, amount, currency, due_date, position, status
  ) VALUES (
    contract_id, gig_row.title,
    package_description || E'\nIncluded revisions: ' || revisions_count,
    price, 'USD', current_date + delivery_days, 1, 'pending'
  ) RETURNING id INTO milestone_id;

  -- This call performs the client wallet debit, escrow credit, fee entry,
  -- transaction history and balanced ledger journal atomically.
  PERFORM public.trine_fund_milestone(milestone_id, _client_id);

  INSERT INTO public.gig_orders(
    gig_id, client_id, freelancer_id, contract_id, tier, amount, currency, delivery_days, revisions
  ) VALUES (
    _gig_id, _client_id, gig_row.freelancer_id, contract_id, _tier,
    price, 'USD', delivery_days, revisions_count
  ) RETURNING id INTO order_id;

  PERFORM public.notify_user(
    gig_row.freelancer_id, 'system', 'New package order', gig_row.title,
    '/contracts/' || contract_id::text
  );

  RETURN jsonb_build_object(
    'order_id', order_id, 'contract_id', contract_id, 'milestone_id', milestone_id,
    'amount', price, 'client_fee', client_fee, 'revisions', revisions_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_gig_order(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_gig_order(uuid, uuid, text) TO service_role;


CREATE OR REPLACE FUNCTION public.create_design_contest(
  _client_id uuid,
  _title text,
  _brief text,
  _category text,
  _prize numeric,
  _deadline timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  wallet_row public.wallets%ROWTYPE;
  contest_id uuid;
  client_fee numeric(12,2);
  total_charge numeric(12,2);
  wallet_account_id uuid;
  escrow_account_id uuid;
  fee_account_id uuid;
  journal_id uuid;
BEGIN
  IF NOT public.has_role(_client_id, 'client') THEN
    RAISE EXCEPTION 'Client account required';
  END IF;
  IF COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = _client_id), false) THEN
    RAISE EXCEPTION 'This account is frozen';
  END IF;
  IF length(trim(_title)) NOT BETWEEN 5 AND 140 OR length(trim(_brief)) NOT BETWEEN 30 AND 5000 THEN
    RAISE EXCEPTION 'Enter a clear title and contest brief';
  END IF;
  IF _prize < 5 OR _prize > 100000 THEN
    RAISE EXCEPTION 'Contest prize must be between $5 and $100,000';
  END IF;
  IF _deadline <= now() OR _deadline > now() + interval '90 days' THEN
    RAISE EXCEPTION 'Choose a deadline within the next 90 days';
  END IF;

  SELECT * INTO wallet_row
    FROM public.wallets
   WHERE user_id = _client_id AND currency::text = 'USD'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USD wallet not found';
  END IF;
  PERFORM public.trine_ensure_wallet_opening_balance(
    _client_id, 'USD', wallet_row.available, wallet_row.in_escrow, _client_id
  );

  client_fee := round(_prize * 0.05, 2);
  total_charge := _prize + client_fee;
  IF wallet_row.available < total_charge THEN
    RAISE EXCEPTION 'Insufficient USD wallet balance. The prize and 5%% client fee must be available.';
  END IF;

  UPDATE public.wallets
     SET available = available - total_charge,
         in_escrow = in_escrow + _prize,
         updated_at = now()
   WHERE user_id = _client_id AND currency::text = 'USD';

  INSERT INTO public.design_contests(client_id, title, brief, category, prize_amount, currency, deadline)
  VALUES (_client_id, trim(_title), trim(_brief), trim(_category), _prize, 'USD', _deadline)
  RETURNING id INTO contest_id;

  INSERT INTO public.transactions(user_id, kind, amount, currency, note)
  VALUES
    (_client_id, 'escrow_fund', _prize, 'USD', 'Design contest prize escrow'),
    (_client_id, 'commission_client', client_fee, 'USD', '5% client fee on contest prize');

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES
    ('wallet:' || _client_id::text || ':USD', 'User available wallet liability', 'liability', _client_id, 'USD', false),
    ('escrow:' || _client_id::text || ':USD', 'Client escrow liability', 'liability', _client_id, 'USD', false)
  ON CONFLICT (account_code) DO NOTHING;
  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES (
    'platform_fee_revenue:USD', 'TRINE platform fee revenue', 'revenue', NULL, 'USD', true
  )
  ON CONFLICT (account_code) DO NOTHING;

  SELECT id INTO wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || _client_id::text || ':USD'
     AND owner_user_id = _client_id AND currency = 'USD';
  SELECT id INTO escrow_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'escrow:' || _client_id::text || ':USD'
     AND owner_user_id = _client_id AND currency = 'USD';
  SELECT id INTO fee_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'platform_fee_revenue:USD'
     AND is_system = true AND currency = 'USD';
  IF wallet_account_id IS NULL OR escrow_account_id IS NULL OR fee_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize design contest ledger accounts';
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    'CF-' || replace(contest_id::text, '-', ''),
    'contest_fund', contest_id::text, 'USD', 'draft',
    'Fund design contest prize and recognize client platform fee', _client_id
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES
    (journal_id, wallet_account_id, 'USD', total_charge, 0, 'Debit client available wallet'),
    (journal_id, escrow_account_id, 'USD', 0, _prize, 'Recognize contest escrow liability'),
    (journal_id, fee_account_id, 'USD', 0, client_fee, 'Recognize client platform fee');

  PERFORM public.trine_post_ledger_journal(journal_id);
  RETURN contest_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_design_contest(uuid, text, text, text, numeric, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_design_contest(uuid, text, text, text, numeric, timestamptz)
  TO service_role;


CREATE OR REPLACE FUNCTION public.choose_design_contest_winner(
  _client_id uuid,
  _contest_id uuid,
  _submission_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  contest_row public.design_contests%ROWTYPE;
  submission_row public.contest_submissions%ROWTYPE;
  client_wallet public.wallets%ROWTYPE;
  freelancer_wallet public.wallets%ROWTYPE;
  fee_rate numeric;
  freelancer_fee numeric(12,2);
  freelancer_payout numeric(12,2);
  wallet_account_id uuid;
  escrow_account_id uuid;
  fee_account_id uuid;
  journal_id uuid;
BEGIN
  SELECT * INTO contest_row
    FROM public.design_contests
   WHERE id = _contest_id
   FOR UPDATE;
  IF NOT FOUND OR contest_row.client_id <> _client_id OR contest_row.status <> 'open' THEN
    RAISE EXCEPTION 'Contest not found or no longer open';
  END IF;

  SELECT * INTO submission_row
    FROM public.contest_submissions
   WHERE id = _submission_id AND contest_id = _contest_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission not found for this contest';
  END IF;

  fee_rate := public.get_freelancer_fee_rate(submission_row.freelancer_id);
  freelancer_fee := round(contest_row.prize_amount * fee_rate, 2);
  freelancer_payout := contest_row.prize_amount - freelancer_fee;

  -- Stable lock order prevents two concurrent awards from deadlocking on wallets.
  PERFORM 1
    FROM public.wallets
   WHERE user_id IN (_client_id, submission_row.freelancer_id)
     AND currency::text = 'USD'
   ORDER BY user_id
   FOR UPDATE;
  SELECT * INTO client_wallet
    FROM public.wallets
   WHERE user_id = _client_id AND currency::text = 'USD';
  IF NOT FOUND OR client_wallet.in_escrow < contest_row.prize_amount THEN
    RAISE EXCEPTION 'Contest prize escrow is missing';
  END IF;
  SELECT * INTO freelancer_wallet
    FROM public.wallets
   WHERE user_id = submission_row.freelancer_id AND currency::text = 'USD';

  PERFORM public.trine_ensure_wallet_opening_balance(
    _client_id, 'USD', client_wallet.available, client_wallet.in_escrow, _client_id
  );
  PERFORM public.trine_ensure_wallet_opening_balance(
    submission_row.freelancer_id, 'USD',
    COALESCE(freelancer_wallet.available, 0),
    COALESCE(freelancer_wallet.in_escrow, 0), _client_id
  );

  UPDATE public.wallets
     SET in_escrow = in_escrow - contest_row.prize_amount,
         updated_at = now()
   WHERE user_id = _client_id AND currency::text = 'USD';

  INSERT INTO public.wallets(user_id, currency, available, in_escrow)
  VALUES (submission_row.freelancer_id, 'USD', freelancer_payout, 0)
  ON CONFLICT (user_id, currency)
  DO UPDATE SET
    available = public.wallets.available + EXCLUDED.available,
    updated_at = now();

  UPDATE public.design_contests
     SET status = 'awarded', winner_submission_id = submission_row.id, updated_at = now()
   WHERE id = contest_row.id;
  UPDATE public.contest_submissions
     SET status = CASE WHEN id = submission_row.id THEN 'winner' ELSE 'not_selected' END
   WHERE contest_id = contest_row.id;

  INSERT INTO public.transactions(user_id, kind, amount, currency, note)
  VALUES
    (submission_row.freelancer_id, 'escrow_release', freelancer_payout, 'USD', 'Winning design contest prize'),
    (submission_row.freelancer_id, 'commission_freelancer', freelancer_fee, 'USD',
      CASE WHEN fee_rate = 0 THEN '0% freelancer platform commission' ELSE 'Freelancer platform commission' END);

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES
    ('escrow:' || _client_id::text || ':USD', 'Client escrow liability', 'liability', _client_id, 'USD', false),
    ('wallet:' || submission_row.freelancer_id::text || ':USD',
      'User available wallet liability', 'liability', submission_row.freelancer_id, 'USD', false)
  ON CONFLICT (account_code) DO NOTHING;

  SELECT id INTO escrow_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'escrow:' || _client_id::text || ':USD'
     AND owner_user_id = _client_id AND currency = 'USD';
  SELECT id INTO wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || submission_row.freelancer_id::text || ':USD'
     AND owner_user_id = submission_row.freelancer_id AND currency = 'USD';

  IF freelancer_fee > 0 THEN
    INSERT INTO public.trine_ledger_accounts(
      account_code, account_name, account_type, owner_user_id, currency, is_system
    ) VALUES (
      'platform_fee_revenue:USD', 'TRINE platform fee revenue', 'revenue', NULL, 'USD', true
    )
    ON CONFLICT (account_code) DO NOTHING;
    SELECT id INTO fee_account_id
      FROM public.trine_ledger_accounts
     WHERE account_code = 'platform_fee_revenue:USD'
       AND is_system = true AND currency = 'USD';
  END IF;

  IF escrow_account_id IS NULL OR wallet_account_id IS NULL
     OR (freelancer_fee > 0 AND fee_account_id IS NULL) THEN
    RAISE EXCEPTION 'Could not initialize contest award ledger accounts';
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    'CR-' || replace(contest_row.id::text, '-', ''),
    'contest_release', contest_row.id::text, 'USD', 'draft',
    'Transfer contest escrow to winning freelancer wallet', _client_id
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES
    (journal_id, escrow_account_id, 'USD', contest_row.prize_amount, 0, 'Release contest escrow liability'),
    (journal_id, wallet_account_id, 'USD', 0, freelancer_payout, 'Credit winner wallet liability');
  IF freelancer_fee > 0 THEN
    INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
    VALUES (journal_id, fee_account_id, 'USD', 0, freelancer_fee, 'Recognize freelancer platform fee');
  END IF;

  PERFORM public.trine_post_ledger_journal(journal_id);
  PERFORM public.notify_user(
    submission_row.freelancer_id, 'system', 'You won a design contest',
    contest_row.title, '/contests/' || contest_row.id::text
  );

  RETURN jsonb_build_object(
    'winner_id', submission_row.freelancer_id,
    'payout', freelancer_payout,
    'fee', freelancer_fee
  );
END;
$$;

REVOKE ALL ON FUNCTION public.choose_design_contest_winner(uuid, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.choose_design_contest_winner(uuid, uuid, uuid)
  TO service_role;


CREATE OR REPLACE FUNCTION public.cancel_design_contest(
  _client_id uuid,
  _contest_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  contest_row public.design_contests%ROWTYPE;
  wallet_row public.wallets%ROWTYPE;
  wallet_account_id uuid;
  escrow_account_id uuid;
  journal_id uuid;
BEGIN
  SELECT * INTO contest_row
    FROM public.design_contests
   WHERE id = _contest_id
   FOR UPDATE;
  IF NOT FOUND OR contest_row.client_id <> _client_id OR contest_row.status <> 'open' THEN
    RAISE EXCEPTION 'Contest not found or no longer open';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.contest_submissions
     WHERE contest_id = contest_row.id
  ) THEN
    RAISE EXCEPTION 'A contest with entries cannot be cancelled. Choose a winner or contact support.';
  END IF;

  SELECT * INTO wallet_row
    FROM public.wallets
   WHERE user_id = _client_id AND currency::text = 'USD'
   FOR UPDATE;
  IF NOT FOUND OR wallet_row.in_escrow < contest_row.prize_amount THEN
    RAISE EXCEPTION 'Contest prize escrow is missing';
  END IF;
  PERFORM public.trine_ensure_wallet_opening_balance(
    _client_id, 'USD', wallet_row.available, wallet_row.in_escrow, _client_id
  );

  UPDATE public.wallets
     SET in_escrow = in_escrow - contest_row.prize_amount,
         available = available + contest_row.prize_amount,
         updated_at = now()
   WHERE user_id = _client_id AND currency::text = 'USD';
  UPDATE public.design_contests
     SET status = 'cancelled', updated_at = now()
   WHERE id = contest_row.id;

  INSERT INTO public.transactions(user_id, kind, amount, currency, note)
  VALUES (
    _client_id, 'escrow_refund', contest_row.prize_amount,
    'USD', 'Cancelled design contest prize refund'
  );

  INSERT INTO public.trine_ledger_accounts(
    account_code, account_name, account_type, owner_user_id, currency, is_system
  ) VALUES
    ('wallet:' || _client_id::text || ':USD', 'User available wallet liability', 'liability', _client_id, 'USD', false),
    ('escrow:' || _client_id::text || ':USD', 'Client escrow liability', 'liability', _client_id, 'USD', false)
  ON CONFLICT (account_code) DO NOTHING;

  SELECT id INTO wallet_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'wallet:' || _client_id::text || ':USD'
     AND owner_user_id = _client_id AND currency = 'USD';
  SELECT id INTO escrow_account_id
    FROM public.trine_ledger_accounts
   WHERE account_code = 'escrow:' || _client_id::text || ':USD'
     AND owner_user_id = _client_id AND currency = 'USD';
  IF wallet_account_id IS NULL OR escrow_account_id IS NULL THEN
    RAISE EXCEPTION 'Could not initialize contest cancellation ledger accounts';
  END IF;

  INSERT INTO public.trine_ledger_journals(
    journal_reference, source_type, source_id, currency, status, description, created_by
  ) VALUES (
    'CX-' || replace(contest_row.id::text, '-', ''),
    'contest_refund', contest_row.id::text, 'USD', 'draft',
    'Return contest prize escrow to client wallet', _client_id
  ) RETURNING id INTO journal_id;

  INSERT INTO public.trine_ledger_entries(journal_id, account_id, currency, debit, credit, memo)
  VALUES
    (journal_id, escrow_account_id, 'USD', contest_row.prize_amount, 0, 'Release contest escrow liability'),
    (journal_id, wallet_account_id, 'USD', 0, contest_row.prize_amount, 'Restore client wallet liability');

  PERFORM public.trine_post_ledger_journal(journal_id);
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_design_contest(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_design_contest(uuid, uuid) TO service_role;
