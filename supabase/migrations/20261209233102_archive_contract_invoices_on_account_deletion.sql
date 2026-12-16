ALTER TABLE public.account_deletion_archive
  ADD COLUMN IF NOT EXISTS contract_invoices jsonb NOT NULL DEFAULT '[]'::jsonb;
