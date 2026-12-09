# Trine Payments Backend (starter scaffold)

Node/Express backend for Paymob payment intake and trusted automation/email tasks. Provider payout execution is intentionally disabled.

To run locally, use `npm install && npm start`, then check `curl localhost:4000/health`.

## What's real vs. what's a placeholder

| Piece | Status |
|---|---|
| Paymob intention creation (`src/services/paymob.js`) | Real request shape, matches Paymob's current Intention API. Needs your live API keys to actually charge a card. |
| Paymob webhook + HMAC verification | Implements Paymob's documented 20-field transaction-processed POST HMAC sequence and constant-time comparison. Still verify against a real dashboard test callback before accepting live payments. |
| Ledger (`src/services/ledger.js`) | Legacy helper retained for reference; do not use it for live payouts. TRINE wallet withdrawals now use an atomic database function that debits the balance and creates the request and transaction together. |
| PayPal Payouts (`src/services/payouts/paypal.js`) | Disabled. The provider helper remains in the repository but is not reachable through the payout route. Do not enable until country eligibility, provider onboarding, and payout reconciliation are verified. |
| Payoneer (`src/services/payouts/payoneer.js`) | Not enabled. Payoneer requires manual partner/program approval and a provider-specific integration. No payout is sent or queued by this backend. |
| Local payout / Paymob Payouts (`src/services/payouts/localPayout.js`) | Not enabled. Paymob disbursements require separate approval and documented account-specific API details. No payout is sent or queued by this backend. |

## Setup

Set `APP_URL` to the frontend's exact origin. If you also use a preview URL, add it to `CORS_ALLOWED_ORIGINS` as a comma-separated exact-origin allow-list. The API rejects browser preflight requests from origins not on that list.

```bash
npm install
cp .env.example .env   # then fill in real keys
npm start                # or npm run dev for auto-restart
```

For Paymob top-ups, set `PAYMOB_EGP_PER_USD` to the EGP amount charged for one USD credited to the wallet. Set `PAYMOB_NOTIFICATION_URL` to this backend's public HTTPS `/api/payments/webhook` endpoint and `PAYMOB_REDIRECTION_URL` to the frontend wallet page. The notification URL is sent with each payment intention. The client must be authenticated; the API derives the account from its verified Supabase access token. A verified webhook is matched to the server-created top-up, checks the exact expected EGP amount and currency, and credits the recorded USD amount atomically. Never store raw card numbers. Card payout methods are blocked until secure gateway tokenization is implemented.

For automatic milestone release, configure a random `AUTO_RELEASE_SECRET`
and schedule an hourly `POST /api/tasks/auto-release` call with
`Authorization: Bearer <secret>`. The database function releases submitted,
undisputed milestones only after 14 days and performs wallet, transaction,
submission and notification updates in one transaction. The endpoint is
intended for a trusted scheduler (for example, your hosting provider's cron).

For transactional notifications, configure `RESEND_API_KEY`,
`RESEND_FROM_EMAIL`, and `APP_URL`. The database notification trigger adds
new proposals, messages, and released milestones to an email outbox. Schedule
`POST /api/tasks/dispatch-email` with the same bearer secret; the worker
claims outbox batches atomically, retries transient failures, and marks
exhausted deliveries for operator review.

The `paymob_topups` table and atomic webhook reconciliation function are
created by the Supabase migrations. TRINE wallet withdrawals use the
`request_withdrawal` database function, which atomically debits the USD
wallet and creates the persistent withdrawal request and transaction.
The separate `/api/payouts/request` endpoint is intentionally disabled and
returns HTTP 503. Admins review requests through TRINE's existing withdrawal
workflow; no automated payout is sent.

## Connecting this to your Lovable frontend

This is a separate backend service — it doesn't run inside Lovable. Deploy
it somewhere that runs a persistent Node process (Railway or Render both
deploy directly from a GitHub repo with minimal config), add your env vars
in that platform's dashboard, then call it from your Lovable app like any
external API:

```js
await fetch('https://your-backend-url/api/payments/charge', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${supabaseAccessToken}`,
  },
  body: JSON.stringify({ amountUsd, billingData }),
});
```

Since both this backend and your Lovable frontend point at the same
Supabase project, balances update in one place and both sides see the
same data — no syncing logic needed between them.

## Endpoints

- `GET /health`
- `POST /api/payments/charge` — create a Paymob payment intention for a client
- `POST /api/payments/webhook` — Paymob calls this after a payment attempt
- `GET /api/payouts/methods?countryCode=EG` — reports that automated payout methods are disabled
- `POST /api/payouts/request` — intentionally returns HTTP 503; it does not send money

## Decisions you still need to make (not code problems — business calls)

1. **Set `PAYMOB_EGP_PER_USD` to your configured USD→EGP rate** in the
   payments backend environment. The rate applies to the EGP card charge;
   the USD amount submitted is what gets credited to the user's USD wallet.
   Keep the rate current and disclose it before taking real payments.
2. **Confirm the Paymob webhook HMAC field order** against your dashboard
   before going live; the current verifier must match that account's exact spec.
3. **Provider onboarding.** Payoneer and Paymob disbursements require approval and account-specific integration details before automated payouts can be built.

## Next pieces to build (in the order I'd suggest)

1. Swap the ledger for a real DB (Postgres + a simple ORM like Prisma is a
   reasonable choice)
2. Order/job model that ties a Paymob transaction to a specific freelancer + job
3. Escrow release logic (client approves → credit ledger, not just "payment succeeded → credit ledger")
4. Admin dashboard or endpoint to review/approve the queued Payoneer and
   local payout requests until those APIs are live
