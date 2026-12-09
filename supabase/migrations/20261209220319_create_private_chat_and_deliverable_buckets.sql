insert into storage.buckets (id, name, public, file_size_limit)
values
  ('chat-attachments', 'chat-attachments', false, 52428800),
  ('deliverables', 'deliverables', false, 52428800)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit;
