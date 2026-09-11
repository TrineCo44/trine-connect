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
| Ledger (`src/services/ledger.js`) | Rewritten to use Trine's **existing** `wallets` (`user_id`, `currency`, `available`) and `transactions` (`user_id`, `kind`, `amount`, `currency`, `note`) tables — no new tables created, nothing to migrate. Uses a fetch-then-update pattern; **replace with an atomic Postgres RPC function before real concurrent traffic** — see the comment at the top of ledger.js. Confirm `wallets` has a unique constraint on `(user_id, currency)` — the upsert relies on it. |
| PayPal Payouts (`src/services/payouts/paypal.js`) | Real API call shape. Hard-blocks any country not on the allow-list in `src/config/index.js` — **Egypt is deliberately not on that list**, because Egyptian PayPal accounts can't receive funds. Don't add it without confirming PayPal's behavior has actually changed. |
| Payoneer (`src/services/payouts/payoneer.js`) | Placeholder — Payoneer requires manual partner/program approval before you get real API credentials. Currently queues requests instead of calling a live API. |
| Local payout / Paymob Payouts (`src/services/payouts/localPayout.js`) | Placeholder — Paymob's disbursement product needs separate approval from your normal Accept account, and the endpoint shape isn't in their public docs as of this build. Currently queues requests. Get the real endpoint from your Paymob account manager once approved. |

## Setup

```bash
npm install
cp .env.example .env   # then fill in real keys
npm start                # or npm run dev for auto-restart
```

No SQL migration needed — this uses Trine's existing `wallets` and
`transactions` tables as-is. Just confirm `wallets` has a unique
constraint on `(user_id, currency)` before relying on the upsert in
`ledger.js`.

## Connecting this to your Lovable frontend

This is a separate backend service — it doesn't run inside Lovable. Deploy
it somewhere that runs a persistent Node process (Railway or Render both
deploy directly from a GitHub repo with minimal config), add your env vars
in that platform's dashboard, then call it from your Lovable app like any
external API:

```js
await fetch('https://your-backend-url/api/payments/charge', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ clientOrderId, amountUsd, freelancerId, billingData }),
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

1. **USD→EGP conversion rate for local payouts.** `localPayout.js` takes an
   `egpRate` param rather than hardcoding one — you decide whether you use
   a live market rate, a fixed rate you update periodically, or a rate with
   a built-in margin. Whatever you pick, disclose it to freelancers.
2. **What currency you actually charge clients in.** The `/charge` route
   defaults to EGP because that's what most Paymob integrations settle in —
   confirm with Paymob whether your account can settle USD before charging
   in USD codepaths.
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
