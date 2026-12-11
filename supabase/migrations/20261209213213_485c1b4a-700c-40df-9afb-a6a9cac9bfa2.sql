-- ===== Messaging upgrades =====
ALTER TABLE public.message_threads
  ADD COLUMN IF NOT EXISTS client_last_read_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS freelancer_last_read_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS last_message_preview text,
  ADD COLUMN IF NOT EXISTS last_message_sender_id uuid;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS attachment_name text,
  ADD COLUMN IF NOT EXISTS attachment_type text,
  ADD COLUMN IF NOT EXISTS attachment_size integer;

-- ===== Notifications =====
DO $$ BEGIN
  CREATE TYPE public.notification_kind AS ENUM (
    'message','proposal_received','proposal_accepted','proposal_declined',
    'milestone_funded','milestone_delivered','milestone_released',
    'dispute_opened','dispute_resolved','withdrawal_update','review_received','system'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind public.notification_kind NOT NULL DEFAULT 'system',
  title text NOT NULL,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own notifications select" ON public.notifications;
CREATE POLICY "own notifications select" ON public.notifications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own notifications update" ON public.notifications;
CREATE POLICY "own notifications update" ON public.notifications
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own notifications delete" ON public.notifications;
CREATE POLICY "own notifications delete" ON public.notifications
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.notify_user(_user_id uuid, _kind public.notification_kind, _title text, _body text, _link text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _user_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (_user_id, _kind, _title, _body, _link);
END; $$;
REVOKE ALL ON FUNCTION public.notify_user(uuid, public.notification_kind, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notify_user(uuid, public.notification_kind, text, text, text) TO service_role;

-- message -> notification + thread preview
CREATE OR REPLACE FUNCTION public.on_message_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE th public.message_threads; recipient uuid; sname text;
BEGIN
  SELECT * INTO th FROM public.message_threads WHERE id = NEW.thread_id;
  IF th.id IS NULL THEN RETURN NEW; END IF;
  recipient := CASE WHEN th.client_id = NEW.sender_id THEN th.freelancer_id ELSE th.client_id END;
  SELECT display_name INTO sname FROM public.profiles WHERE id = NEW.sender_id;

  UPDATE public.message_threads SET
    last_message_at = NEW.created_at,
    last_message_preview = left(COALESCE(NULLIF(NEW.body, ''), COALESCE(NEW.attachment_name, 'Attachment')), 160),
    last_message_sender_id = NEW.sender_id,
    client_last_read_at = CASE WHEN client_id = NEW.sender_id THEN NEW.created_at ELSE client_last_read_at END,
    freelancer_last_read_at = CASE WHEN freelancer_id = NEW.sender_id THEN NEW.created_at ELSE freelancer_last_read_at END
  WHERE id = NEW.thread_id;

  PERFORM public.notify_user(recipient, 'message', COALESCE(sname, 'New message'),
    left(COALESCE(NULLIF(NEW.body, ''), 'Sent an attachment'), 140), '/messages/' || NEW.thread_id::text);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_on_message_insert ON public.messages;
CREATE TRIGGER trg_on_message_insert AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.on_message_insert();

-- proposal notifications
CREATE OR REPLACE FUNCTION public.on_proposal_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE jtitle text; jclient uuid; fname text;
BEGIN
  SELECT title, client_id INTO jtitle, jclient FROM public.jobs WHERE id = NEW.job_id;
  IF TG_OP = 'INSERT' THEN
    SELECT display_name INTO fname FROM public.profiles WHERE id = NEW.freelancer_id;
    PERFORM public.notify_user(jclient, 'proposal_received', 'New proposal received',
      COALESCE(fname, 'A freelancer') || ' applied to "' || COALESCE(jtitle, 'your job') || '"', '/proposals');
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'accepted' THEN
      PERFORM public.notify_user(NEW.freelancer_id, 'proposal_accepted', 'Your proposal was accepted',
        'You were hired for "' || COALESCE(jtitle, 'a job') || '"', '/contracts');
    ELSIF NEW.status = 'declined' THEN
      PERFORM public.notify_user(NEW.freelancer_id, 'proposal_declined', 'Proposal not selected',
        'Your proposal for "' || COALESCE(jtitle, 'a job') || '" was declined', '/proposals');
    END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_on_proposal_change ON public.proposals;
CREATE TRIGGER trg_on_proposal_change AFTER INSERT OR UPDATE ON public.proposals
  FOR EACH ROW EXECUTE FUNCTION public.on_proposal_change();

-- payment milestone notifications
CREATE OR REPLACE FUNCTION public.on_payment_milestone_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j public.payment_jobs;
BEGIN
  SELECT * INTO j FROM public.payment_jobs WHERE id = NEW.job_id;
  IF NEW.stage IS DISTINCT FROM OLD.stage THEN
    IF NEW.stage = 'funded' THEN
      PERFORM public.notify_user(j.freelancer_id, 'milestone_funded', 'Escrow funded',
        '"' || NEW.title || '" is funded — you can start working', '/tracker');
    ELSIF NEW.stage = 'delivered' THEN
      PERFORM public.notify_user(j.client_id, 'milestone_delivered', 'Work delivered',
        '"' || NEW.title || '" was marked delivered', '/tracker');
    ELSIF NEW.stage = 'released' THEN
      PERFORM public.notify_user(j.freelancer_id, 'milestone_released', 'Payment released',
        'Funds for "' || NEW.title || '" were released to you', '/earnings');
    END IF;
  END IF;
  IF NEW.dispute_flag AND NOT COALESCE(OLD.dispute_flag, false) THEN
    PERFORM public.notify_user(CASE WHEN NEW.dispute_raised_by = j.client_id THEN j.freelancer_id ELSE j.client_id END,
      'dispute_opened', 'Dispute opened', 'A dispute was opened on "' || NEW.title || '"', '/tracker');
  END IF;
  IF COALESCE(OLD.dispute_flag, false) AND NOT NEW.dispute_flag AND NEW.dispute_resolved_at IS NOT NULL THEN
    PERFORM public.notify_user(j.client_id, 'dispute_resolved', 'Dispute resolved', 'The dispute on "' || NEW.title || '" was resolved', '/tracker');
    PERFORM public.notify_user(j.freelancer_id, 'dispute_resolved', 'Dispute resolved', 'The dispute on "' || NEW.title || '" was resolved', '/tracker');
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_on_pmilestone_change ON public.payment_milestones;
CREATE TRIGGER trg_on_pmilestone_change AFTER UPDATE ON public.payment_milestones
  FOR EACH ROW EXECUTE FUNCTION public.on_payment_milestone_change();

-- withdrawal notifications
CREATE OR REPLACE FUNCTION public.on_withdrawal_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.notify_user(NEW.user_id, 'withdrawal_update', 'Withdrawal ' || NEW.status::text,
      NEW.amount::text || ' ' || NEW.currency || ' — ' || NEW.status::text, '/wallet');
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_on_withdrawal_change ON public.withdrawal_requests;
CREATE TRIGGER trg_on_withdrawal_change AFTER UPDATE ON public.withdrawal_requests
  FOR EACH ROW EXECUTE FUNCTION public.on_withdrawal_change();

-- review notifications
CREATE OR REPLACE FUNCTION public.on_review_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_user(NEW.reviewee_id, 'review_received', 'You received a review',
    NEW.rating::text || '/5 stars', '/profile');
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_on_review_insert ON public.reviews;
CREATE TRIGGER trg_on_review_insert AFTER INSERT ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.on_review_insert();

-- ===== Saved / bookmarked jobs =====
CREATE TABLE IF NOT EXISTS public.saved_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);
GRANT SELECT, INSERT, DELETE ON public.saved_jobs TO authenticated;
GRANT ALL ON public.saved_jobs TO service_role;
ALTER TABLE public.saved_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own saved jobs" ON public.saved_jobs;
CREATE POLICY "own saved jobs" ON public.saved_jobs
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ===== Referrals =====
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code text;
UPDATE public.profiles SET referral_code = upper(substr(replace(id::text, '-', ''), 1, 8)) WHERE referral_code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_referral_code_key ON public.profiles (referral_code);

CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_used text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  reward_amount numeric(14,2) NOT NULL DEFAULT 0,
  reward_currency text NOT NULL DEFAULT 'EGP',
  rewarded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referred_user_id)
);
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "see own referrals" ON public.referrals;
CREATE POLICY "see own referrals" ON public.referrals
  FOR SELECT TO authenticated USING (auth.uid() = referrer_id OR auth.uid() = referred_user_id);

-- new signups get a referral code + referral link recorded
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ref_code text; ref_owner uuid;
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url, language, referral_code)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url',
    COALESCE(NEW.raw_user_meta_data->>'language', 'en'),
    upper(substr(replace(NEW.id::text, '-', ''), 1, 8))
  )
  ON CONFLICT (id) DO NOTHING;

  ref_code := upper(NULLIF(trim(NEW.raw_user_meta_data->>'referral_code'), ''));
  IF ref_code IS NOT NULL THEN
    SELECT id INTO ref_owner FROM public.profiles WHERE referral_code = ref_code AND id <> NEW.id;
    IF ref_owner IS NOT NULL THEN
      INSERT INTO public.referrals (referrer_id, referred_user_id, code_used)
      VALUES (ref_owner, NEW.id, ref_code)
      ON CONFLICT (referred_user_id) DO NOTHING;
      PERFORM public.notify_user(ref_owner, 'system', 'Someone joined with your invite',
        'Your referral reward unlocks after their first released milestone.', '/referrals');
    END IF;
  END IF;
  RETURN NEW;
END; $$;

-- ===== Chat attachment access =====
DROP POLICY IF EXISTS "chat attachments upload" ON storage.objects;
CREATE POLICY "chat attachments upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-attachments' AND (storage.foldername(name))[1] IN (
    SELECT id::text FROM public.message_threads WHERE client_id = auth.uid() OR freelancer_id = auth.uid()
  ));

DROP POLICY IF EXISTS "chat attachments read" ON storage.objects;
CREATE POLICY "chat attachments read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'chat-attachments' AND (storage.foldername(name))[1] IN (
    SELECT id::text FROM public.message_threads WHERE client_id = auth.uid() OR freelancer_id = auth.uid()
  ));