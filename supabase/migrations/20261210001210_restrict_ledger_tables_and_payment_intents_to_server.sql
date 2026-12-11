REVOKE ALL ON TABLE public.trine_ledger_accounts, public.trine_ledger_entries, public.trine_ledger_journals
  FROM anon, authenticated;
REVOKE ALL ON TABLE public.trine_payment_intents
  FROM anon, authenticated;
GRANT SELECT ON TABLE public.trine_payment_intents TO authenticated;
