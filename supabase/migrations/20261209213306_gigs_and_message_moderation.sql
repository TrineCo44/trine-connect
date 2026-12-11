ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_frozen boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.freelancer_gigs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 5 AND 120),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 20 AND 4000),
  category text NOT NULL,
  packages jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS freelancer_gigs_active_idx
  ON public.freelancer_gigs (is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS freelancer_gigs_owner_idx
  ON public.freelancer_gigs (freelancer_id, updated_at DESC);

ALTER TABLE public.freelancer_gigs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.freelancer_gigs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.freelancer_gigs TO authenticated;
GRANT ALL ON public.freelancer_gigs TO service_role;

CREATE POLICY "Active gigs are public" ON public.freelancer_gigs
  FOR SELECT USING (is_active OR auth.uid() = freelancer_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Freelancers manage own gigs" ON public.freelancer_gigs
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = freelancer_id
    AND public.has_role(auth.uid(), 'freelancer')
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = auth.uid()), false)
  );
CREATE POLICY "Freelancers update own gigs" ON public.freelancer_gigs
  FOR UPDATE TO authenticated
  USING (auth.uid() = freelancer_id)
  WITH CHECK (
    auth.uid() = freelancer_id
    AND public.has_role(auth.uid(), 'freelancer')
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = auth.uid()), false)
  );
CREATE POLICY "Freelancers delete own gigs" ON public.freelancer_gigs
  FOR DELETE TO authenticated
  USING (
    auth.uid() = freelancer_id
    AND NOT COALESCE((SELECT p.account_frozen FROM public.profiles p WHERE p.id = auth.uid()), false)
  );

CREATE TABLE IF NOT EXISTS public.flagged_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL UNIQUE REFERENCES public.messages(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES public.message_threads(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reasons text[] NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'warned', 'frozen', 'dismissed')),
  admin_note text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flagged_messages_queue_idx
  ON public.flagged_messages (status, created_at DESC);
CREATE INDEX IF NOT EXISTS flagged_messages_sender_idx
  ON public.flagged_messages (sender_id, created_at DESC);

ALTER TABLE public.flagged_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.flagged_messages FROM anon, authenticated;
GRANT ALL ON public.flagged_messages TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_frozen_account_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NOT NULL
    AND NOT public.has_role(actor, 'admin')
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = actor AND p.account_frozen
    )
  THEN
    RAISE EXCEPTION 'This account is frozen and cannot make changes';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_frozen_account_writes() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'jobs', 'proposals', 'contracts', 'milestones', 'wallets',
    'payout_methods', 'messages', 'message_threads', 'job_invitations',
    'freelancer_gigs', 'reviews', 'reports', 'disputes', 'notifications', 'saved_jobs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS prevent_frozen_account_writes ON public.%I', table_name);
    EXECUTE format(
      'CREATE TRIGGER prevent_frozen_account_writes BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.prevent_frozen_account_writes()',
      table_name
    );
  END LOOP;
END;
$$;
