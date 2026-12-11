-- Track emails intentionally suppressed by a user's notification preferences.
alter table public.email_outbox
  drop constraint if exists email_outbox_status_check;

alter table public.email_outbox
  add constraint email_outbox_status_check
  check (status in ('queued', 'processing', 'sent', 'failed', 'skipped'));
