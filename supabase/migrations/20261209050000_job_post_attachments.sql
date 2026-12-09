-- Store client-provided reference files with each job post.
alter table public.jobs
  add column if not exists attachments jsonb not null default '[]'::jsonb;

comment on column public.jobs.attachments is 'Metadata for private reference files stored under job-attachments/<client user id>/ in the deliverables bucket.';
