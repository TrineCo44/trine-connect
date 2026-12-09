CREATE OR REPLACE FUNCTION public.choose_design_contest_winner(_client_id uuid, _contest_id uuid, _submission_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  c public.design_contests%ROWTYPE;
  s public.contest_submissions%ROWTYPE;
  fee numeric(12,2) := 0.00;
  payout numeric(12,2);
BEGIN
  SELECT * INTO c FROM public.design_contests WHERE id = _contest_id FOR UPDATE;
  IF NOT FOUND OR c.client_id <> _client_id OR c.status <> 'open' THEN RAISE EXCEPTION 'Contest not found or no longer open'; END IF;
  SELECT * INTO s FROM public.contest_submissions WHERE id = _submission_id AND contest_id = _contest_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found for this contest'; END IF;
  payout := c.prize_amount;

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
    VALUES
      (s.freelancer_id,'escrow_release',payout,'USD','Winning design contest prize'),
      (s.freelancer_id,'commission_freelancer',0,'USD','0% freelancer platform commission — client pays 5% platform fee');

  PERFORM public.notify_user(s.freelancer_id,'system','You won a design contest',c.title,'/contests/' || c.id::text);
  RETURN jsonb_build_object('winner_id',s.freelancer_id,'payout',payout,'fee',fee);
END;
$function$;
REVOKE ALL ON FUNCTION public.choose_design_contest_winner(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.choose_design_contest_winner(uuid, uuid, uuid) TO service_role;
