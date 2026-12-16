# TRINE payment and automation backend

This is a separate Node/Express service used for Paymob payment-intention creation, verified payment webhooks, trusted scheduled tasks, and transactional email dispatch.

**Automated payout execution is deliberately disabled.** Wallet withdrawal requests are created atomically in Supabase and reviewed through TRINE's existing admin workflow. This service does not send PayPal, Payoneer, or local Egyptian payouts.

## Current implementation

| Area | Current state |
|---|---|
| Paymob payment intention | Sandbox flow implemented; live-key credentials are explicitly rejected in code until refund/chargeback reconciliation is implemented and verified |
| Paymob webhook | HMAC verification, signed Paymob order ID, integration ID, currency and exact amount checks; records a provider event and posts a balanced double-entry ledger journal before crediting the USD wallet |
| Payment retries | A per-user database advisory lock permits one pending top-up per user; idempotency keys resume the same checkout or safely reclaim stale setup attempts |
| Payment refunds / chargebacks | Not yet reconciled back into the wallet; **live payments must remain disabled until reversal handling is implemented and tested** |
| Wallet withdrawals | Atomic Supabase request, persistent request queue and admin review; no automated provider transfer |
| Milestone escrow | Atomic wallet debit, 5% client fee, escrow reservation, release, cancellation and dispute resolution; balanced ledger journals mirror wallet movements |
| Freelancer commission | 0% |
| Auto-release | Trusted scheduler calls the protected endpoint; only active, undisputed submitted milestones older than 14 days are released |
| Email | Outbox and retry worker are implemented; requires Resend credentials and a trusted scheduler |

## Run locally

```bash
npm install
cp .env.example .env
# Fill in the required values in .env
npm start
curl http://localhost:4000/health
```

Use a server-only Supabase secret key in `SUPABASE_SERVICE_ROLE_KEY`. Never put that key in the frontend, a public repository, or a browser environment variable.

## Required environment

- `SUPABASE_URL`: standalone TRINE Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only Supabase secret key.
- `APP_URL`: exact frontend origin, without a path.
- `CORS_ALLOWED_ORIGINS`: comma-separated exact preview origins, if needed.
- `PAYMOB_PUBLIC_KEY`, `PAYMOB_SECRET_KEY`, `PAYMOB_HMAC_SECRET`, and at least one configured integration ID: `PAYMOB_INTEGRATION_ID_CARD` and/or `PAYMOB_INTEGRATION_ID_WALLET`.
- `PAYMOB_NOTIFICATION_URL`: public HTTPS URL ending in `/api/payments/webhook`.
- `PAYMOB_REDIRECTION_URL`: public HTTPS frontend return URL, normally the wallet page.
- `PAYMOB_EGP_PER_USD`: the configured EGP amount charged for one USD credited.
- `AUTO_RELEASE_SECRET`: long random secret used by trusted scheduled task calls.
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL`: required for email delivery.

Optional provider payout variables are documented in `.env.example`, but they are not used while automated payouts are disabled.

## Paymob flow

1. The authenticated frontend calls `POST /api/payments/charge` with the USD amount and a stable UUID `requestKey`.
2. The backend derives the account from the verified Supabase access token, validates the amount and configuration, and atomically claims the user's idempotency key under a database advisory lock. Repeated calls reuse the saved checkout, wait while another request is creating it, or safely reclaim a stale attempt.
3. Paymob returns the customer to the frontend and sends a transaction-processed webhook to `PAYMOB_NOTIFICATION_URL`.
4. The backend validates the HMAC, configured integration ID and signed Paymob `order.id`; the unsigned merchant reference is only a secondary consistency check. The database function verifies the exact expected EGP amount and currency, marks the TRINE payment intent succeeded, records the provider event, posts a balanced processor-clearing-to-wallet journal, credits the recorded USD amount once, writes the transaction, and clears the stored checkout secret.

The current HMAC verifier implements Paymob's documented 20-field transaction-processed sequence and compares signatures in constant time. Each user may have only one pending top-up; repeated requests resume the saved checkout rather than create another. The admin page exposes read-only provider, payment-intent, webhook-event and ledger-journal monitoring. Verify the HMAC sequence and signed order ID with a real sandbox callback from the merchant dashboard before accepting any live payment.

**Do not enable live payments until wallet reversals for refunds and chargebacks are implemented.** The current webhook does not reverse an already-credited top-up when Paymob later reports a refund or chargeback.

## Trusted scheduled tasks

- `POST /api/tasks/auto-release`: call hourly with `Authorization: Bearer <AUTO_RELEASE_SECRET>`.
- `POST /api/tasks/dispatch-email`: call on a regular schedule with the same secret.

The database performs milestone release and email-outbox claiming atomically. Use a hosting provider's trusted cron or another scheduler; do not expose the secret in the browser.

## Hosting

Deploy this folder as a separate Node service on Railway or Render:

- Root directory: `backend`
- Build/install command: `npm ci`
- Start command: `npm start`
- Health check: `/health`

After deployment, set the environment variables above in the hosting provider's secret settings. Then set the frontend's `VITE_PAYMENTS_BACKEND_URL` in the Vercel Preview environment to the backend's HTTPS origin and redeploy the migration preview.

## Endpoints

- `GET /health`
- `POST /api/payments/charge`
- `POST /api/payments/webhook` (Paymob server callback; HMAC protected)
- `GET /api/payouts/methods` (reports automated payouts disabled)
- `POST /api/payouts/request` (returns HTTP 503 by design)
- `POST /api/tasks/auto-release`
- `POST /api/tasks/dispatch-email`

## Decisions and access still required

1. Supply the Paymob sandbox credentials and confirm the merchant's EGP/USD conversion rate.
2. Choose the refund and chargeback policy, including whether the 5% client fee is refundable.
3. Complete Paymob sandbox testing, including successful payment, failed payment, duplicate webhook, refund and chargeback cases.
4. Complete provider onboarding before automated payouts can be enabled.
