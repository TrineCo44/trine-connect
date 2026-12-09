CREATE TABLE public.portfolio_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  freelancer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  image_url text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.portfolio_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portfolio_items TO authenticated;
GRANT ALL ON public.portfolio_items TO service_role;

ALTER TABLE public.portfolio_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Portfolio items are public" ON public.portfolio_items FOR SELECT USING (true);
CREATE POLICY "Freelancers manage own portfolio" ON public.portfolio_items FOR ALL TO authenticated
  USING (auth.uid() = freelancer_id) WITH CHECK (auth.uid() = freelancer_id);

CREATE TRIGGER t_portfolio_items_updated BEFORE UPDATE ON public.portfolio_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX portfolio_items_freelancer_idx ON public.portfolio_items(freelancer_id, position);

-- Reviews: allow after a milestone release, and dedupe
DROP POLICY IF EXISTS "Contract party leaves review" ON public.reviews;
CREATE POLICY "Contract party leaves review" ON public.reviews FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = reviewer_id
  AND EXISTS (
    SELECT 1 FROM public.contracts c
    WHERE c.id = reviews.contract_id
      AND (auth.uid() = c.client_id OR auth.uid() = c.freelancer_id)
      AND (
        c.status IN ('completed','active')
        AND (
          c.status = 'completed'
          OR EXISTS (SELECT 1 FROM public.milestones m WHERE m.contract_id = c.id AND m.status = 'released')
        )
      )
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS reviews_contract_reviewer_uniq ON public.reviews(contract_id, reviewer_id);

CREATE OR REPLACE FUNCTION public.recalc_freelancer_rating()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE target uuid;
BEGIN
  target := COALESCE(NEW.reviewee_id, OLD.reviewee_id);
  UPDATE public.freelancer_profiles fp
    SET rating_avg = COALESCE(sub.avg_rating, 0),
        rating_count = COALESCE(sub.cnt, 0)
  FROM (
    SELECT AVG(rating)::numeric(3,2) AS avg_rating, COUNT(*) AS cnt
    FROM public.reviews WHERE reviewee_id = target
  ) sub
  WHERE fp.user_id = target;
  RETURN COALESCE(NEW, OLD);
END; $$;

CREATE TRIGGER t_reviews_recalc_rating
AFTER INSERT OR UPDATE OR DELETE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.recalc_freelancer_rating();