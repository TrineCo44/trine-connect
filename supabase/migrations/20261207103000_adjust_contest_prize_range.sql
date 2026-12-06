ALTER TABLE public.design_contests
  DROP CONSTRAINT IF EXISTS design_contests_prize_amount_check;
ALTER TABLE public.design_contests
  ADD CONSTRAINT design_contests_prize_amount_check CHECK (prize_amount BETWEEN 5 AND 100000);

CREATE OR REPLACE FUNCTION public.create_design_contest(_client_id uuid,_title text,_brief text,_category text,_prize numeric,_deadline timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE fee numeric(12,2); w public.wallets%ROWTYPE; contest_id uuid;
BEGIN
  IF NOT public.has_role(_client_id,'client') THEN RAISE EXCEPTION 'Client account required'; END IF;
  IF COALESCE((SELECT account_frozen FROM public.profiles WHERE id = _client_id),false) THEN RAISE EXCEPTION 'This account is frozen'; END IF;
  IF length(trim(_title)) NOT BETWEEN 5 AND 140 OR length(trim(_brief)) NOT BETWEEN 30 AND 5000 THEN RAISE EXCEPTION 'Enter a clear title and contest brief'; END IF;
  IF _prize < 5 OR _prize > 100000 THEN RAISE EXCEPTION 'Contest prize must be between $5 and $100,000'; END IF;
  IF _deadline <= now() OR _deadline > now() + interval '90 days' THEN RAISE EXCEPTION 'Choose a deadline within the next 90 days'; END IF;
  fee := round(_prize * 0.05,2);
  SELECT * INTO w FROM public.wallets WHERE user_id = _client_id AND currency = 'USD' FOR UPDATE;
  IF NOT FOUND OR w.available < _prize + fee THEN RAISE EXCEPTION 'Insufficient USD wallet balance. The prize and 5%% client fee must be available.'; END IF;
  UPDATE public.wallets SET available = available - _prize - fee, in_escrow = in_escrow + _prize, updated_at = now()
    WHERE user_id = _client_id AND currency = 'USD';
  INSERT INTO public.design_contests(client_id,title,brief,category,prize_amount,currency,deadline)
    VALUES (_client_id,trim(_title),trim(_brief),trim(_category),_prize,'USD',_deadline)
    RETURNING id INTO contest_id;
  INSERT INTO public.transactions(user_id,kind,amount,currency,note)
    VALUES (_client_id,'escrow_fund',_prize,'USD','Design contest prize escrow'),
           (_client_id,'commission_client',fee,'USD','5% client fee on contest prize');
  RETURN contest_id;
END; $$;
