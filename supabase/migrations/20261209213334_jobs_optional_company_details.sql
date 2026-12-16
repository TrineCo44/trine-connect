-- Optional company information attached to each client job post.
-- All fields are nullable so existing jobs and clients remain unchanged.
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS company_name TEXT,
  ADD COLUMN IF NOT EXISTS company_website TEXT,
  ADD COLUMN IF NOT EXISTS company_size TEXT,
  ADD COLUMN IF NOT EXISTS company_description TEXT;

NOTIFY pgrst, 'reload schema';
