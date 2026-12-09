# Trine Payments Backend (starter scaffold)

Node/Express backend covering: charging clients via Paymob, an internal
USD ledger, and a payout router across PayPal, Payoneer, and Egypt's
local rails (Vodafone Cash / InstaPay / Fawry).

Tested and confirmed to boot and respond correctly (`npm install && npm start`,
then `curl localhost:4000/health`).

## What's real vs. what's a placeholder

| Piece | Status |
|---|---|
| Paymob intention creation (`src/services/paymob.js`) | Real request shape, matches Paymob's current Intention API. Needs your live API keys to actually charge a card. |
| Paymob webhook + HMAC verification | Real logic. **Confirm the exact ordered field list against your Paymob dashboard's HMAC spec before going live** — Paymob has changed this list across API versions, and a wrong field order means the check silently always fails or always passes. |
| Ledger (`src/services/ledger.js`) | Uses Trine's existing wallets/transactions tables. Paymob top-ups and automatic escrow releases use atomic database functions. Payout requests still use a fetch-then-update pattern and must be made atomic before real concurrent payout traffic. |
| PayPal Payouts (`src/services/payouts/paypal.js`) | Real API call shape. Hard-blocks any country not on the allow-list in `src/config/index.js` — **Egypt is deliberately not on that list**, because Egyptian PayPal accounts can't receive funds. Don't add it without confirming PayPal's behavior has actually changed. |
| Payoneer (`src/services/payouts/payoneer.js`) | Placeholder — Payoneer requires manual partner/program approval before you get real API credentials. Currently queues requests instead of calling a live API. |
| Local payout / Paymob Payouts (`src/services/payouts/localPayout.js`) | Placeholder — Paymob's disbursement product needs separate approval from your normal Accept account, and the endpoint shape isn't in their public docs as of this build. Currently queues requests. Get the real endpoint from your Paymob account manager once approved. |

## Setup

Set `APP_URL` to the frontend's exact origin. If you also use a preview URL, add it to `CORS_ALLOWED_ORIGINS` as a comma-separated exact-origin allow-list. The API rejects browser preflight requests from origins not on that list.

```bash
npm install
cp .env.example .env   # then fill in real keys
npm start                # or npm run dev for auto-restart
```

For Paymob top-ups, apply the Supabase migrations and set `PAYMOB_EGP_PER_USD`
to the EGP amount charged for one USD credited to the wallet. The client must
be authenticated; the API derives the account from its verified Supabase
access token. A verified webhook is matched to the server-created top-up and
credited atomically in USD, using the USD amount recorded before checkout.
Never store raw card numbers. Card payout methods remain unavailable until a
gateway tokenization flow is configured.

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
created by the Supabase migrations. Other backend payout paths still use
`ledger.js` and need a separate atomic ledger migration before handling
concurrent real payouts.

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
- `GET /api/payouts/methods?countryCode=EG` — which payout methods to show a freelancer
- `POST /api/payouts/request` — trigger a payout via whichever method the freelancer picked

## Decisions you still need to make (not code problems — business calls)

1. **Set `PAYMOB_EGP_PER_USD` to your configured USD→EGP rate** in the
   payments backend environment. The rate applies to the EGP card charge;
   the USD amount submitted is what gets credited to the user's USD wallet.
   Keep the rate current and disclose it before taking real payments.
2. **Confirm the Paymob webhook HMAC field order** against your dashboard
   before going live; the current verifier must match that account's exact spec.
3. **Payoneer & Paymob Payouts approval timelines.** Both require applying
   and waiting on the provider, not just writing code. Start those
   applications now if you haven't — they're the actual bottleneck, not
   the integration code.

## Next pieces to build (in the order I'd suggest)

1. Swap the ledger for a real DB (Postgres + a simple ORM like Prisma is a
   reasonable choice)
2. Order/job model that ties a Paymob transaction to a specific freelancer + job
3. Escrow release logic (client approves → credit ledger, not just "payment succeeded → credit ledger")
4. Admin dashboard or endpoint to review/approve the queued Payoneer and
   local payout requests until those APIs are live
