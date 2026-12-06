-- TRINE freelancer progression, earned visibility and Top Rated commission benefit.
-- Levels are derived from completed contracts, real review aggregates, trust score and ID verification.
CREATE OR REPLACE FUNCTION public.get_freelancer_level(_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN COALESCE(fp.completed_contracts, 0) >= 75
      AND COALESCE(fp.rating_avg, 0) >= 4.90
      AND COALESCE(fp.rating_count, 0) >= 30
      AND COALESCE(p.trust_score, 0) >= 95
      AND COALESCE(p.id_verified, false) THEN 4
    WHEN COALESCE(fp.completed_contracts, 0) >= 30
      AND COALESCE(fp.rating_avg, 0) >= 4.80
      AND COALESCE(fp.rating_count, 0) >= 15
      AND COALESCE(p.trust_score, 0) >= 90
      AND COALESCE(p.id_verified, false) THEN 3
    WHEN COALESCE(fp.completed_contracts, 0) >= 15
      AND COALESCE(fp.rating_avg, 0) >= 4.70
      AND COALESCE(fp.rating_count, 0) >= 8 THEN 2
    WHEN COALESCE(fp.completed_contracts, 0) >= 5
      AND COALESCE(fp.rating_avg, 0) >= 4.50
      AND COALESCE(fp.rating_count, 0) >= 3 THEN 1
    ELSE 0
  END
  FROM public.freelancer_profiles fp
  JOIN public.profiles p ON p.id = fp.user_id
  WHERE fp.user_id = _user_id
$$;

CREATE OR REPLACE FUNCTION public.get_freelancer_fee_rate(_user_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN public.get_freelancer_level(_user_id) >= 3 THEN 0::numeric ELSE 0.05::numeric END
$$;

REVOKE ALL ON FUNCTION public.get_freelancer_level(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_freelancer_fee_rate(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_freelancer_level(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_freelancer_fee_rate(uuid) TO service_role;

-- Keep completed-contract counts tied to contract state rather than client-editable profile data.
CREATE OR REPLACE FUNCTION public.sync_freelancer_completed_contracts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_user uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_user := OLD.freelancer_id;
  ELSE
    target_user := NEW.freelancer_id;
  END IF;

  UPDATE public.freelancer_profiles fp
  SET completed_contracts = (
    SELECT COUNT(*)::integer FROM public.contracts c
    WHERE c.freelancer_id = target_user AND c.status = 'completed'
  ), updated_at = now()
  WHERE fp.user_id = target_user;

  IF TG_OP = 'UPDATE' AND OLD.freelancer_id IS DISTINCT FROM NEW.freelancer_id THEN
    UPDATE public.freelancer_profiles fp
    SET completed_contracts = (
      SELECT COUNT(*)::integer FROM public.contracts c
      WHERE c.freelancer_id = OLD.freelancer_id AND c.status = 'completed'
    ), updated_at = now()
    WHERE fp.user_id = OLD.freelancer_id;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_freelancer_completed_contracts ON public.contracts;
CREATE TRIGGER sync_freelancer_completed_contracts
AFTER INSERT OR UPDATE OF status, freelancer_id OR DELETE ON public.contracts
FOR EACH ROW EXECUTE FUNCTION public.sync_freelancer_completed_contracts();

UPDATE public.freelancer_profiles fp
SET completed_contracts = (
  SELECT COUNT(*)::integer FROM public.contracts c
  WHERE c.freelancer_id = fp.user_id AND c.status = 'completed'
);

-- The scheduled auto-release path must apply the same earned fee benefit as manual releases.
CREATE OR REPLACE FUNCTION public.auto_release_submitted_milestones()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  milestone record;
  amount numeric(14,2);
  freelancer_fee numeric(14,2);
  freelancer_payout numeric(14,2);
  fee_rate numeric;
  latest_submission_id uuid;
  released_count integer := 0;
BEGIN
  FOR milestone IN
    SELECT m.id, m.contract_id, m.title, m.amount, m.currency,
      c.client_id, c.freelancer_id
    FROM public.milestones m
    JOIN public.contracts c ON c.id = m.contract_id
    WHERE m.status = 'submitted'
      AND m.submitted_at <= now() - interval '14 days'
    ORDER BY m.submitted_at
    FOR UPDATE OF m SKIP LOCKED
  LOOP
    amount := milestone.amount;
    fee_rate := public.get_freelancer_fee_rate(milestone.freelancer_id);
    freelancer_fee := round(amount * fee_rate, 2);
    freelancer_payout := amount - freelancer_fee;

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
      (milestone.freelancer_id, milestone.contract_id, milestone.id, 'commission_freelancer', freelancer_fee, milestone.currency,
       CASE WHEN fee_rate = 0 THEN '0% freelancer fee — Top Rated benefit' ELSE '5% freelancer fee' END);

    PERFORM public.notify_user(milestone.freelancer_id, 'milestone_released', 'Milestone auto-released — payment released',
      milestone.title, format('/contracts/%s', milestone.contract_id));
    PERFORM public.notify_user(milestone.client_id, 'milestone_released', 'Milestone auto-released',
      format('%s was released after 14 days without a review', milestone.title), format('/contracts/%s', milestone.contract_id));
    released_count := released_count + 1;
  END LOOP;
  RETURN released_count;
END;
$$;
REVOKE ALL ON FUNCTION public.auto_release_submitted_milestones() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_release_submitted_milestones() TO service_role;

-- Contest prize payouts also honour the 0% Top Rated / Trine Pro freelancer commission.
CREATE OR REPLACE FUNCTION public.choose_design_contest_winner(_client_id uuid,_contest_id uuid,_submission_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.design_contests%ROWTYPE;
  s public.contest_submissions%ROWTYPE;
  fee numeric(12,2);
  payout numeric(12,2);
  fee_rate numeric;
BEGIN
  SELECT * INTO c FROM public.design_contests WHERE id = _contest_id FOR UPDATE;
  IF NOT FOUND OR c.client_id <> _client_id OR c.status <> 'open' THEN RAISE EXCEPTION 'Contest not found or no longer open'; END IF;
  SELECT * INTO s FROM public.contest_submissions WHERE id = _submission_id AND contest_id = _contest_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found for this contest'; END IF;
  fee_rate := public.get_freelancer_fee_rate(s.freelancer_id);
  fee := round(c.prize_amount * fee_rate,2);
  payout := c.prize_amount - fee;
  UPDATE public.wallets SET in_escrow = in_escrow - c.prize_amount, updated_at = now()
    WHERE user_id = c.client_id AND currency = 'USD' AND in_escrow >= c.prize_amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contest prize escrow is missing'; END IF;
  INSERT INTO public.wallets(user_id,currency,available,in_escrow)
    VALUES (s.freelancer_id,'USD',payout,0)
    ON CONFLICT (user_id,currency) DO UPDATE
    SET available = public.wallets.available + EXCLUDED.available, updated_at = now();
  UPDATE public.design_contests SET status = 'awarded', winner_submission_id = s.id, updated_at = now() WHERE id = c.id;
  UPDATE public.contest_submissions SET status = CASE WHEN id = s.id THEN 'winner' ELSE 'not_selected' END WHERE contest_id = c.id;
  INSERT INTO public.transactions(user_id,kind,amount,currency,note)
    VALUES (s.freelancer_id,'escrow_release',payout,'USD','Winning design contest prize'),
      (s.freelancer_id,'commission_freelancer',fee,'USD',
       CASE WHEN fee_rate = 0 THEN '0% freelancer fee — Top Rated benefit' ELSE '5% freelancer fee on contest prize' END);
  PERFORM public.notify_user(s.freelancer_id,'system','You won a design contest',c.title,'/contests/' || c.id::text);
  RETURN jsonb_build_object('winner_id',s.freelancer_id,'payout',payout,'fee',fee);
END;
$$;
REVOKE ALL ON FUNCTION public.choose_design_contest_winner(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.choose_design_contest_winner(uuid,uuid,uuid) TO service_role;
