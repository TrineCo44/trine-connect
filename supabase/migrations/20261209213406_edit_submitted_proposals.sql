-- Keep a private audit trail for edits to submitted proposals.
CREATE TABLE IF NOT EXISTS public.proposal_edit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  previous_cover_letter text NOT NULL,
  previous_bid_amount numeric(12,2) NOT NULL,
  previous_delivery_days integer NOT NULL,
  new_cover_letter text NOT NULL,
  new_bid_amount numeric(12,2) NOT NULL,
  new_delivery_days integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.proposal_edit_history ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.proposal_edit_history TO authenticated;
GRANT ALL ON public.proposal_edit_history TO service_role;

CREATE POLICY "Proposal parties can view edit history"
ON public.proposal_edit_history FOR SELECT TO authenticated
USING (
  freelancer_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.proposals p
    JOIN public.jobs j ON j.id = p.job_id
    WHERE p.id = proposal_id AND j.client_id = auth.uid()
  )
);

CREATE OR REPLACE FUNCTION public.update_my_proposal(
  _proposal_id uuid,
  _cover_letter text,
  _bid_amount numeric,
  _delivery_days integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  proposal_row public.proposals%ROWTYPE;
  client_user_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF length(trim(_cover_letter)) < 20 OR length(_cover_letter) > 4000 THEN
    RAISE EXCEPTION 'Cover letter must be between 20 and 4000 characters';
  END IF;
  IF _bid_amount < 1 OR _bid_amount > 100000000 THEN
    RAISE EXCEPTION 'Bid amount is outside the allowed range';
  END IF;
  IF _delivery_days < 1 OR _delivery_days > 365 THEN
    RAISE EXCEPTION 'Delivery time must be between 1 and 365 days';
  END IF;

  SELECT p.* INTO proposal_row
  FROM public.proposals p
  WHERE p.id = _proposal_id AND p.freelancer_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proposal not found or you do not own it';
  END IF;
  IF proposal_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending proposals can be edited';
  END IF;

  SELECT j.client_id INTO client_user_id
  FROM public.jobs j
  WHERE j.id = proposal_row.job_id AND j.status = 'open'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This job is no longer accepting proposal changes';
  END IF;

  INSERT INTO public.proposal_edit_history (
    proposal_id, freelancer_id, previous_cover_letter, previous_bid_amount,
    previous_delivery_days, new_cover_letter, new_bid_amount, new_delivery_days
  ) VALUES (
    proposal_row.id, auth.uid(), proposal_row.cover_letter, proposal_row.bid_amount,
    proposal_row.delivery_days, trim(_cover_letter), _bid_amount, _delivery_days
  );

  UPDATE public.proposals
  SET cover_letter = trim(_cover_letter),
      bid_amount = _bid_amount,
      delivery_days = _delivery_days,
      updated_at = now()
  WHERE id = proposal_row.id;

  PERFORM public.notify_user(
    client_user_id,
    'system',
    'A proposal was updated',
    'A freelancer updated their proposal for one of your jobs.',
    '/proposals'
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_proposal(uuid, text, numeric, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_proposal(uuid, text, numeric, integer) TO authenticated;
