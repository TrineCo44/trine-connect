-- Auto-approval timer for payment_milestones (tracker system)
-- When a freelancer marks a milestone as delivered, a 7-day timer starts.
-- If the client does not approve or dispute, the milestone is auto-approved.

ALTER TABLE public.payment_milestones
  ADD COLUMN IF NOT EXISTS auto_approve_at timestamptz;

COMMENT ON COLUMN public.payment_milestones.auto_approve_at IS
  'When set, the milestone will be automatically approved if the client remains silent past this timestamp.';

-- Function that auto-approves expired delivered milestones
CREATE OR REPLACE FUNCTION public.auto_approve_payment_milestones()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m record;
  approved_count integer := 0;
BEGIN
  FOR m IN
    SELECT id, job_id
    FROM public.payment_milestones
    WHERE stage = 'delivered'
      AND auto_approve_at IS NOT NULL
      AND auto_approve_at <= now()
      AND dispute_flag IS NOT TRUE
    ORDER BY auto_approve_at
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.payment_milestones
    SET stage = 'approved',
        approved_at = now(),
        updated_at = now()
    WHERE id = m.id
      AND stage = 'delivered';

    IF FOUND THEN
      approved_count := approved_count + 1;
    END IF;
  END LOOP;

  RETURN approved_count;
END;
$$;

REVOKE ALL ON FUNCTION public.auto_approve_payment_milestones() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_approve_payment_milestones() TO service_role;
