-- Allow signed-in users to read and update the company details collected in account settings.
-- These columns were added after the original profile column-level grants were defined.
GRANT SELECT (company_name, company_website, company_size, company_description)
  ON public.profiles TO authenticated;

GRANT UPDATE (company_name, company_website, company_size, company_description)
  ON public.profiles TO authenticated;

NOTIFY pgrst, 'reload schema';
