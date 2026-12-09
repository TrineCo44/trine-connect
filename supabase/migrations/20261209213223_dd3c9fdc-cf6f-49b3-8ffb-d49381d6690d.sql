ALTER TYPE public.payout_method_type ADD VALUE IF NOT EXISTS 'bank_account';
ALTER TYPE public.payout_method_type ADD VALUE IF NOT EXISTS 'card';
ALTER TYPE public.payout_method_type ADD VALUE IF NOT EXISTS 'paypal';
ALTER TYPE public.payout_method_type ADD VALUE IF NOT EXISTS 'payoneer';

ALTER TABLE public.payout_methods
  ADD COLUMN IF NOT EXISTS nickname text,
  ADD COLUMN IF NOT EXISTS holder_name text,
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS country text;

ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS holder_name text,
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS fee_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reference text;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS reference text;