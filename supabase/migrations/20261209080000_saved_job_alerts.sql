ALTER TYPE public.notification_kind ADD VALUE IF NOT EXISTS 'job_alert';

-- Saved job alerts: users can subscribe to a keyword/category combination.
CREATE TABLE IF NOT EXISTS public.job_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'all',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_alerts_query_length CHECK (char_length(query) <= 80),
  CONSTRAINT job_alerts_category_length CHECK (char_length(category) <= 80),
  CONSTRAINT job_alerts_nonempty CHECK ((nullif(trim(query), '') IS NOT NULL OR category <> 'all')),
  CONSTRAINT job_alerts_user_query_category_unique UNIQUE (user_id, query, category)
);

ALTER TABLE public.job_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can read their own job alerts" ON public.job_alerts;
CREATE POLICY "Users can read their own job alerts"
  ON public.job_alerts FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert their own job alerts" ON public.job_alerts;
CREATE POLICY "Users can insert their own job alerts"
  ON public.job_alerts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update their own job alerts" ON public.job_alerts;
CREATE POLICY "Users can update their own job alerts"
  ON public.job_alerts FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete their own job alerts" ON public.job_alerts;
CREATE POLICY "Users can delete their own job alerts"
  ON public.job_alerts FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS job_alerts_active_category_idx
  ON public.job_alerts (category) WHERE active = true;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_alerts TO authenticated;
