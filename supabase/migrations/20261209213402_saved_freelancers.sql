-- Save freelancer profiles for quick access by clients.
CREATE TABLE IF NOT EXISTS public.saved_freelancers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_freelancers_not_self CHECK (user_id <> freelancer_id),
  CONSTRAINT saved_freelancers_unique UNIQUE (user_id, freelancer_id)
);

CREATE INDEX IF NOT EXISTS saved_freelancers_user_created_idx
  ON public.saved_freelancers (user_id, created_at DESC);

ALTER TABLE public.saved_freelancers ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.saved_freelancers TO authenticated;
GRANT ALL ON public.saved_freelancers TO service_role;

DROP POLICY IF EXISTS "Users manage their saved freelancers" ON public.saved_freelancers;
CREATE POLICY "Users manage their saved freelancers"
  ON public.saved_freelancers
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND user_id <> freelancer_id);
