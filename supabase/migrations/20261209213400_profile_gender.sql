-- Add an optional, private gender field to user profile records.
alter table public.profiles
  add column if not exists gender text;

alter table public.profiles
  add constraint profiles_gender_check
  check (gender is null or gender in ('male', 'female'));

comment on column public.profiles.gender is 'Optional profile gender selection; not exposed on public profile views.';
