CREATE TABLE IF NOT EXISTS public.milestone_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id uuid NOT NULL REFERENCES public.milestones(id) ON DELETE CASCADE,
  freelancer_id uuid NOT NULL,
  round integer NOT NULL DEFAULT 1,
  note text,
  links text[] NOT NULL DEFAULT '{}',
  files jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'submitted',
  client_feedback text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.milestone_submissions TO authenticated;
GRANT ALL ON public.milestone_submissions TO service_role;
ALTER TABLE public.milestone_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Contract parties read submissions" ON public.milestone_submissions;
CREATE POLICY "Contract parties read submissions" ON public.milestone_submissions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.milestones m
    JOIN public.contracts c ON c.id = m.contract_id
    WHERE m.id = milestone_submissions.milestone_id
      AND (auth.uid() IN (c.client_id, c.freelancer_id) OR public.has_role(auth.uid(), 'admin'))
  ));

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
    freelancer_fee := round(amount * 0.05, 2);
    freelancer_payout := amount - freelancer_fee;

    UPDATE public.wallets
    SET in_escrow = in_escrow - amount, updated_at = now()
    WHERE user_id = milestone.client_id
      AND currency = milestone.currency
      AND in_escrow >= amount;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cannot auto-release milestone %: client escrow balance is insufficient', milestone.id;
    END IF;

    INSERT INTO public.wallets (user_id, currency, available, in_escrow)
    VALUES (milestone.freelancer_id, milestone.currency, freelancer_payout, 0)
    ON CONFLICT (user_id, currency)
    DO UPDATE SET
      available = public.wallets.available + EXCLUDED.available,
      updated_at = now();

    UPDATE public.milestones
    SET status = 'released', approved_at = now(), released_at = now(), updated_at = now()
    WHERE id = milestone.id AND status = 'submitted';

    SELECT id INTO latest_submission_id
    FROM public.milestone_submissions
    WHERE milestone_id = milestone.id
    ORDER BY created_at DESC
    LIMIT 1;

    IF latest_submission_id IS NOT NULL THEN
      UPDATE public.milestone_submissions
      SET status = 'approved', reviewed_at = now()
      WHERE id = latest_submission_id;
    END IF;

    INSERT INTO public.transactions (user_id, contract_id, milestone_id, kind, amount, currency, note)
    VALUES
      (milestone.freelancer_id, milestone.contract_id, milestone.id, 'escrow_release', freelancer_payout, milestone.currency, 'Auto-released after 14 days'),
      (milestone.freelancer_id, milestone.contract_id, milestone.id, 'commission_freelancer', freelancer_fee, milestone.currency, '5% freelancer fee');

    PERFORM public.notify_user(
      milestone.freelancer_id,
      'milestone_released',
      'Milestone auto-released — payment released',
      milestone.title,
      format('/contracts/%s', milestone.contract_id)
    );
    PERFORM public.notify_user(
      milestone.client_id,
      'milestone_released',
      'Milestone auto-released',
      format('%s was released after 14 days without a review', milestone.title),
      format('/contracts/%s', milestone.contract_id)
    );

    released_count := released_count + 1;
  END LOOP;

  RETURN released_count;
END;
$$;

REVOKE ALL ON FUNCTION public.auto_release_submitted_milestones() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_release_submitted_milestones() TO service_role;
