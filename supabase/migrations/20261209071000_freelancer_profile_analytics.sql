-- Record daily unique visits to visible freelancer profiles for owner analytics.
CREATE TABLE IF NOT EXISTS public.freelancer_profile_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  viewed_on date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT freelancer_profile_views_not_self CHECK (freelancer_id <> viewer_id),
  CONSTRAINT freelancer_profile_views_daily_unique UNIQUE (freelancer_id, viewer_id, viewed_on)
);

CREATE INDEX IF NOT EXISTS freelancer_profile_views_owner_date_idx
  ON public.freelancer_profile_views (freelancer_id, viewed_on DESC);

ALTER TABLE public.freelancer_profile_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.freelancer_profile_views FROM anon, authenticated;
GRANT ALL ON public.freelancer_profile_views TO service_role;
