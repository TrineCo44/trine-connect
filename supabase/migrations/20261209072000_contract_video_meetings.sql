-- Private Daily video meetings for active TRINE contracts.
CREATE TABLE IF NOT EXISTS public.contract_video_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_room_name text NOT NULL UNIQUE,
  daily_room_url text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended', 'expired')),
  expires_at timestamptz NOT NULL,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contract_video_meetings_contract_created_idx
  ON public.contract_video_meetings (contract_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS contract_video_meetings_one_active_per_contract
  ON public.contract_video_meetings (contract_id)
  WHERE status = 'active';

ALTER TABLE public.contract_video_meetings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contract_video_meetings FROM anon, authenticated;
GRANT ALL ON public.contract_video_meetings TO service_role;
