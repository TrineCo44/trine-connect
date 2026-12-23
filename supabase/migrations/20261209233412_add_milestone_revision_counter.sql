ALTER TABLE public.milestones
  ADD COLUMN IF NOT EXISTS revision_count integer NOT NULL DEFAULT 0
  CHECK (revision_count >= 0);
