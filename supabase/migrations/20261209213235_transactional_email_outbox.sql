CREATE TABLE public.email_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  notification_id uuid NOT NULL UNIQUE REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  link text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE INDEX email_outbox_queue_idx ON public.email_outbox(status, next_attempt_at, created_at);
GRANT ALL ON public.email_outbox TO service_role;
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.enqueue_transactional_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.kind IN ('proposal_received', 'message', 'milestone_released') THEN
    INSERT INTO public.email_outbox (notification_id, user_id, title, body, link)
    VALUES (NEW.id, NEW.user_id, NEW.title, NEW.body, NEW.link)
    ON CONFLICT (notification_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER notification_email_outbox
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.enqueue_transactional_email();

CREATE OR REPLACE FUNCTION public.claim_transactional_emails(_batch_size integer DEFAULT 50)
RETURNS SETOF public.email_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH claimed AS (
    SELECT id
    FROM public.email_outbox
    WHERE status = 'queued'
      AND next_attempt_at <= now()
      AND attempts < 5
    ORDER BY created_at
    LIMIT greatest(1, least(_batch_size, 100))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.email_outbox e
  SET status = 'processing', attempts = attempts + 1
  FROM claimed
  WHERE e.id = claimed.id
  RETURNING e.*;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_transactional_email() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_transactional_emails(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_transactional_emails(integer) TO service_role;
