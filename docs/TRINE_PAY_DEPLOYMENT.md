# TRINE Pay deployment and verification

This document is the release checklist for the TRINE Pay hybrid payment and ledger foundation.

## Before applying migrations

1. Take a database backup and use a non-production Lovable Cloud environment first.
2. Reconcile or complete every pre-existing Paymob top-up that is still pending. Top-ups created before the signed-order-ID change do not have a stored `paymob_order_id`; they cannot be auto-credited by the new webhook lookup.
3. Confirm that the Paymob account, merchant entity and payment activity are approved for the relevant country, currency and transaction type.
4. Keep the new provider registry disabled until provider onboarding, legal review and production approval are complete.
5. Confirm that the existing Paymob HMAC secret, card integration ID, public key, secret key, notification URL and EGP/USD conversion setting are stored as server-side environment secrets. Set `PAYMOB_NOTIFICATION_URL` to the public HTTPS URL of the backend `/api/payments/webhook` endpoint; also configure the same callback in the Paymob dashboard if your account requires it. Never put them in frontend variables or source control.

## Migration order

Apply these migrations in timestamp order through the correct Lovable Cloud database migration workflow:

1. `supabase/migrations/20261209200000_trine_pay_hybrid_foundation.sql`
2. `supabase/migrations/20261209210000_trine_atomic_withdrawal_engine.sql`
3. `supabase/migrations/20261209220000_trine_marketplace_escrow_ledger.sql`

Do not run them against a different Supabase project. The migration set creates internal accounting and orchestration records; it does not itself hold, transfer or insure customer funds.

## Post-migration verification

Run these checks in the Lovable Cloud SQL editor:

```sql
-- Core TRINE Pay tables exist.
select
  to_regclass('public.trine_payment_providers') as providers,
  to_regclass('public.trine_payment_intents') as intents,
  to_regclass('public.trine_payment_events') as events,
  to_regclass('public.trine_ledger_accounts') as ledger_accounts,
  to_regclass('public.trine_ledger_journals') as ledger_journals,
  to_regclass('public.trine_ledger_entries') as ledger_entries;

-- Required transaction RPCs exist.
select p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'trine_request_withdrawal',
    'trine_fund_milestone',
    'trine_release_milestone',
    'complete_paymob_topup',
    'complete_mutual_contract_cancellation',
    'create_gig_order',
    'create_design_contest',
    'choose_design_contest_winner',
    'cancel_design_contest'
  )
order by p.proname;

-- Confirm new provider routing is not enabled by default.
select code, environment, enabled, live_approved
from public.trine_payment_providers
order by code;

-- Identify legacy pending top-ups requiring manual reconciliation.
select merchant_order_id, user_id, amount_usd, created_at
from public.paymob_topups
where status = 'pending'
  and paymob_order_id is null
order by created_at;
```

## Non-production transaction tests

Use test accounts and test balances only:

- Submit the same withdrawal twice with the same idempotency key; the wallet must be debited once.
- Submit two concurrent withdrawals against one wallet; neither may overspend the available balance.
- Reject a withdrawal; its wallet amount and ledger journal must be reversed once.
- Complete a withdrawal; the payout payable, provider clearing and processing fee journal must balance.
- Fund, release, auto-release and mutually cancel a milestone; verify wallet totals, status transitions and balanced journals.
- Create and cancel a design contest; award a contest; verify the prize and fee journals.
- Replay a successful Paymob webhook; verify that the wallet is credited once.
- Send a final failed Paymob callback; verify that the payment intent is marked failed and no wallet balance changes. The top-up remains pending to prevent a second checkout while the original intention could still succeed; a later successful attempt on the same intention must still complete correctly.
- Treat Paymob refund and void notifications as manual reconciliation events until a separately tested reversal workflow is enabled.
- Tamper with the Paymob signed order ID, amount, currency, integration ID or HMAC; no wallet credit must occur.
- Confirm that a browser redirect or uploaded receipt alone never marks a payment as paid.

Run backend unit tests with:

```bash
cd backend
npm ci
npm test
```

## Accounting and production sign-off

Legacy wallet balances are bootstrapped through an account explicitly named **Legacy wallet opening balance clearing — unreconciled**. This is a temporary reconciliation account, not evidence that customer funds are held in a segregated bank or provider account. Finance must reconcile it against actual provider and bank statements before production accounting sign-off.

Only licensed third-party providers should perform regulated card acquiring, custody, escrow holding, settlement and payouts. Keep live provider routing disabled until legal, provider, security and operational approvals are complete.
