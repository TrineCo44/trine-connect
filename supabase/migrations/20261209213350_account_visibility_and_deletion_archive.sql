-- Account visibility and deletion audit archive.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_hidden boolean NOT NULL DEFAULT false;

DROP POLICY IF EXISTS "Profiles are readable by everyone" ON public.profiles;
CREATE POLICY "Public profiles exclude hidden accounts" ON public.profiles
  FOR SELECT USING (account_hidden = false OR auth.uid() = id);

DROP POLICY IF EXISTS "Freelancer profiles are public" ON public.freelancer_profiles;
CREATE POLICY "Public freelancer profiles exclude hidden accounts" ON public.freelancer_profiles
  FOR SELECT USING (
    auth.uid() = user_id OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id AND p.account_hidden = false
    )
  );

CREATE TABLE IF NOT EXISTS public.account_deletion_archive (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_user_id uuid NOT NULL UNIQUE,
  wallets jsonb NOT NULL DEFAULT '[]'::jsonb,
  transactions jsonb NOT NULL DEFAULT '[]'::jsonb,
  withdrawals jsonb NOT NULL DEFAULT '[]'::jsonb,
  paymob_topups jsonb NOT NULL DEFAULT '[]'::jsonb,
  contracts jsonb NOT NULL DEFAULT '[]'::jsonb,
  milestones jsonb NOT NULL DEFAULT '[]'::jsonb,
  invoices jsonb NOT NULL DEFAULT '[]'::jsonb,
  payment_jobs jsonb NOT NULL DEFAULT '[]'::jsonb,
  payment_milestones jsonb NOT NULL DEFAULT '[]'::jsonb,
  payment_transactions jsonb NOT NULL DEFAULT '[]'::jsonb,
  archived_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_deletion_archive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletion_archive FROM anon, authenticated;
GRANT ALL ON public.account_deletion_archive TO service_role;
