alter table public.profiles
  add column if not exists company_name text,
  add column if not exists company_website text,
  add column if not exists company_size text,
  add column if not exists company_description text;

alter table public.profiles
  add constraint profiles_company_name_length check (company_name is null or char_length(company_name) <= 120),
  add constraint profiles_company_website_length check (company_website is null or char_length(company_website) <= 500),
  add constraint profiles_company_size_length check (company_size is null or char_length(company_size) <= 40),
  add constraint profiles_company_description_length check (company_description is null or char_length(company_description) <= 1000);
