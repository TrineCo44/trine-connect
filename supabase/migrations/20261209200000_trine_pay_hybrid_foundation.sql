-- TRINE Pay: hybrid payment orchestration and immutable double-entry ledger foundation.
-- This migration creates internal records only. It does not custody, move, or release real funds.
-- Provider integrations must remain sandbox-only until licensed-provider onboarding and legal approval.

CREATE TABLE public.trine_payment_providers (
  code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  display_name text NOT NULL,
  provider_type text NOT NULL CHECK (provider_type IN ('card_acquirer','wallet','bank_transfer','mobile_money','escrow','payout')),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','live')),
  enabled boolean NOT NULL DEFAULT false,
  live_approved boolean NOT NULL DEFAULT false,
  capabilities text[] NOT NULL DEFAULT '{}',
  public_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (environment <> 'live' OR live_approved = true),
  CHECK (enabled = false OR environment = 'sandbox' OR live_approved = true)
);
ALTER TABLE public.trine_payment_providers ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.trine_payment_providers TO service_role;

CREATE TABLE public.trine_payment_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  provider_code text NOT NULL REFERENCES public.trine_payment_providers(code),
  client_reference text NOT NULL UNIQUE,
  provider_reference text,
  idempotency_key text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created','requires_action','processing','succeeded','failed','cancelled','expired','refunded')),
  description text,
  return_url text,
  expires_at timestamptz,
  provider_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  failure_code text,
  failure_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key),
  UNIQUE (provider_code, provider_reference)
);
CREATE INDEX trine_payment_intents_user_idx
  ON public.trine_payment_intents(user_id, created_at DESC);
CREATE INDEX trine_payment_intents_status_idx
  ON public.trine_payment_intents(status, created_at);
ALTER TABLE public.trine_payment_intents ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.trine_payment_intents TO authenticated;
GRANT ALL ON public.trine_payment_intents TO service_role;
CREATE POLICY "Users can view their own payment intents"
  ON public.trine_payment_intents FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE TABLE public.trine_payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text NOT NULL REFERENCES public.trine_payment_providers(code),
  payment_intent_id uuid REFERENCES public.trine_payment_intents(id) ON DELETE RESTRICT,
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  signature_verified boolean NOT NULL DEFAULT false,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processing_status text NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','processing','processed','ignored','failed')),
  processing_error text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (provider_code, provider_event_id)
);
CREATE INDEX trine_payment_events_intent_idx
  ON public.trine_payment_events(payment_intent_id, received_at DESC);
ALTER TABLE public.trine_payment_events ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.trine_payment_events TO service_role;

-- Ledger journals are immutable once posted. Every posted journal must balance to zero.
CREATE TABLE public.trine_ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text NOT NULL UNIQUE,
  account_name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('asset','liability','equity','revenue','expense')),
  owner_user_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((is_system AND owner_user_id IS NULL) OR (NOT is_system AND owner_user_id IS NOT NULL))
);
ALTER TABLE public.trine_ledger_accounts ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.trine_ledger_accounts TO service_role;

CREATE TABLE public.trine_ledger_journals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_reference text NOT NULL UNIQUE,
  source_type text NOT NULL,
  source_id text,
  payment_intent_id uuid REFERENCES public.trine_payment_intents(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','void')),
  description text,
  created_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  posted_at timestamptz
);
CREATE INDEX trine_ledger_journals_source_idx
  ON public.trine_ledger_journals(source_type, source_id);
ALTER TABLE public.trine_ledger_journals ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.trine_ledger_journals TO service_role;

CREATE TABLE public.trine_ledger_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  journal_id uuid NOT NULL REFERENCES public.trine_ledger_journals(id) ON DELETE RESTRICT,
  account_id uuid NOT NULL REFERENCES public.trine_ledger_accounts(id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  debit numeric(14,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit numeric(14,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  memo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);
CREATE INDEX trine_ledger_entries_journal_idx ON public.trine_ledger_entries(journal_id);
CREATE INDEX trine_ledger_entries_account_idx ON public.trine_ledger_entries(account_id, created_at DESC);
ALTER TABLE public.trine_ledger_entries ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.trine_ledger_entries TO service_role;

CREATE OR REPLACE FUNCTION public.trine_post_ledger_journal(_journal_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  journal_row public.trine_ledger_journals%ROWTYPE;
  entry_count integer;
  debit_total numeric(18,2);
  credit_total numeric(18,2);
BEGIN
  SELECT * INTO journal_row
  FROM public.trine_ledger_journals
  WHERE id = _journal_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ledger journal not found';
  END IF;
  IF journal_row.status = 'posted' THEN
    RETURN false;
  END IF;
  IF journal_row.status <> 'draft' THEN
    RAISE EXCEPTION 'Only draft journals can be posted';
  END IF;

  SELECT count(*), coalesce(sum(debit),0), coalesce(sum(credit),0)
    INTO entry_count, debit_total, credit_total
  FROM public.trine_ledger_entries
  WHERE journal_id = _journal_id
    AND currency = journal_row.currency;

  IF entry_count < 2 OR debit_total <= 0 OR debit_total <> credit_total THEN
    RAISE EXCEPTION 'Ledger journal must contain at least two entries and balance exactly';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.trine_ledger_entries
    WHERE journal_id = _journal_id AND currency <> journal_row.currency
  ) THEN
    RAISE EXCEPTION 'Ledger entry currency must match its journal';
  END IF;

  UPDATE public.trine_ledger_journals
  SET status = 'posted', posted_at = now()
  WHERE id = _journal_id AND status = 'draft';

  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.trine_post_ledger_journal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trine_post_ledger_journal(uuid) TO service_role;

-- Prevent modification or deletion of posted journal records and their entries.
CREATE OR REPLACE FUNCTION public.trine_guard_posted_ledger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  target_journal uuid;
BEGIN
  IF TG_TABLE_NAME = 'trine_ledger_journals' THEN
    target_journal := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
  ELSE
    target_journal := CASE WHEN TG_OP = 'DELETE' THEN OLD.journal_id ELSE NEW.journal_id END;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.trine_ledger_journals
    WHERE id = target_journal AND status = 'posted'
  ) THEN
    RAISE EXCEPTION 'Posted ledger records are immutable';
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
REVOKE ALL ON FUNCTION public.trine_guard_posted_ledger() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trine_guard_posted_journal
  BEFORE UPDATE OR DELETE ON public.trine_ledger_journals
  FOR EACH ROW EXECUTE FUNCTION public.trine_guard_posted_ledger();
CREATE TRIGGER trine_guard_posted_entry
  BEFORE INSERT OR UPDATE OR DELETE ON public.trine_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.trine_guard_posted_ledger();


-- Registry metadata only: the existing Paymob top-up route keeps its current
-- credentials and environment. New provider routing remains disabled.
INSERT INTO public.trine_payment_providers(
  code, display_name, provider_type, environment, enabled, live_approved, capabilities
) VALUES (
  'paymob', 'Paymob', 'card_acquirer', 'sandbox', false, false,
  ARRAY['wallet_topups','egp','signed_webhooks']::text[]
)
ON CONFLICT (code) DO NOTHING;
