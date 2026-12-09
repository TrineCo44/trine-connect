ALTER TABLE public.freelancer_profiles
  ADD COLUMN IF NOT EXISTS availability_status text NOT NULL DEFAULT 'available';

ALTER TABLE public.freelancer_profiles
  DROP CONSTRAINT IF EXISTS freelancer_profiles_availability_status_check;

ALTER TABLE public.freelancer_profiles
  ADD CONSTRAINT freelancer_profiles_availability_status_check
  CHECK (availability_status IN ('available', 'busy', 'unavailable'));

COMMENT ON COLUMN public.freelancer_profiles.availability_status IS
  'Freelancer-controlled public availability indicator; it does not guarantee acceptance or delivery dates.';
