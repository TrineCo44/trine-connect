-- Mutual contract reviews, persistent ratings for every account, and profile cover images.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS rating_avg numeric(3,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rating_count integer NOT NULL DEFAULT 0;

-- Keep column-level grants aligned with the existing profile privacy model.
GRANT SELECT (id, display_name, avatar_url, cover_url, headline, country, language, verification, id_verified, trust_score, rating_avg, rating_count, referral_code, created_at, updated_at)
  ON public.profiles TO authenticated;
GRANT UPDATE (display_name, avatar_url, cover_url, headline, country, language)
  ON public.profiles TO authenticated;

-- Backfill real averages. New accounts remain at 0.00 with zero reviews.
UPDATE public.profiles p
SET rating_avg = COALESCE(r.avg_rating, 0),
    rating_count = COALESCE(r.review_count, 0)
FROM (
  SELECT reviewee_id, AVG(rating)::numeric(3,2) AS avg_rating, COUNT(*)::integer AS review_count
  FROM public.reviews
  GROUP BY reviewee_id
) r
WHERE p.id = r.reviewee_id;

UPDATE public.profiles
SET rating_avg = 0, rating_count = 0
WHERE id NOT IN (SELECT DISTINCT reviewee_id FROM public.reviews);

UPDATE public.freelancer_profiles fp
SET rating_avg = COALESCE(r.avg_rating, 0),
    rating_count = COALESCE(r.review_count, 0)
FROM (
  SELECT reviewee_id, AVG(rating)::numeric(3,2) AS avg_rating, COUNT(*)::integer AS review_count
  FROM public.reviews
  GROUP BY reviewee_id
) r
WHERE fp.user_id = r.reviewee_id;

UPDATE public.freelancer_profiles
SET rating_avg = 0, rating_count = 0
WHERE user_id NOT IN (SELECT DISTINCT reviewee_id FROM public.reviews);

-- Only authenticated users may read reviews, for both client and freelancer profiles.
DROP POLICY IF EXISTS "Signed-in users read freelancer or own reviews" ON public.reviews;
DROP POLICY IF EXISTS "Signed-in users can read all profile reviews" ON public.reviews;
CREATE POLICY "Signed-in users can read all profile reviews" ON public.reviews
  FOR SELECT TO authenticated USING (true);

-- A reviewer may rate only the other party on their own eligible contract.
DROP POLICY IF EXISTS "Contract party leaves review" ON public.reviews;
CREATE POLICY "Contract party leaves review" ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = reviewer_id
    AND reviewee_id = CASE
      WHEN auth.uid() = (SELECT c.client_id FROM public.contracts c WHERE c.id = contract_id)
      THEN (SELECT c.freelancer_id FROM public.contracts c WHERE c.id = contract_id)
      ELSE (SELECT c.client_id FROM public.contracts c WHERE c.id = contract_id)
    END
    AND EXISTS (
      SELECT 1 FROM public.contracts c
      WHERE c.id = contract_id
        AND auth.uid() IN (c.client_id, c.freelancer_id)
        AND (
          c.status = 'completed'
          OR (c.status = 'active' AND EXISTS (
            SELECT 1 FROM public.milestones m
            WHERE m.contract_id = c.id AND m.status = 'released'
          ))
        )
    )
  );

-- Recalculate both freelancer and client public rating totals from the source reviews table.
CREATE OR REPLACE FUNCTION public.recalc_freelancer_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_id uuid;
  avg_rating numeric(3,2);
  review_count integer;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.reviewee_id IS DISTINCT FROM NEW.reviewee_id THEN
    SELECT COALESCE(AVG(rating), 0)::numeric(3,2), COUNT(*)::integer
      INTO avg_rating, review_count
      FROM public.reviews WHERE reviewee_id = OLD.reviewee_id;
    UPDATE public.profiles SET rating_avg = avg_rating, rating_count = review_count WHERE id = OLD.reviewee_id;
    UPDATE public.freelancer_profiles SET rating_avg = avg_rating, rating_count = review_count WHERE user_id = OLD.reviewee_id;
  END IF;

  target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.reviewee_id ELSE NEW.reviewee_id END;
  SELECT COALESCE(AVG(rating), 0)::numeric(3,2), COUNT(*)::integer
    INTO avg_rating, review_count
    FROM public.reviews WHERE reviewee_id = target_id;

  UPDATE public.profiles
    SET rating_avg = avg_rating, rating_count = review_count
    WHERE id = target_id;
  UPDATE public.freelancer_profiles
    SET rating_avg = avg_rating, rating_count = review_count
    WHERE user_id = target_id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Public profile cover images; each signed-in user can manage only their own folder.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('profile-covers', 'profile-covers', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Profile covers are publicly readable" ON storage.objects;
CREATE POLICY "Profile covers are publicly readable" ON storage.objects
  FOR SELECT USING (bucket_id = 'profile-covers');

DROP POLICY IF EXISTS "Users upload their own profile covers" ON storage.objects;
CREATE POLICY "Users upload their own profile covers" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'profile-covers' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users update their own profile covers" ON storage.objects;
CREATE POLICY "Users update their own profile covers" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'profile-covers' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'profile-covers' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users delete their own profile covers" ON storage.objects;
CREATE POLICY "Users delete their own profile covers" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'profile-covers' AND (storage.foldername(name))[1] = auth.uid()::text);
