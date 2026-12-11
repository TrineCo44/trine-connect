# TRINE release and connection checklist

This repository contains the Lovable frontend, standalone Supabase migration history, and a separate Node payment/automation backend. The migration branch is a clean-start migration: old authentication users and marketplace activity are intentionally not copied.

## Deployment architecture

- Frontend: keep the existing Lovable app; Vercel is used for branch previews and deployment automation.
- Database/auth/storage: standalone Supabase project in Frankfurt.
- Payment and trusted automation API: separate Node service described by the root `render.yaml` Blueprint.
- Payment provider: Paymob sandbox only until refund/chargeback reversal and merchant-account verification are complete.
- Automated payout execution: intentionally disabled. Withdrawals are reserved atomically and reviewed in TRINE admin.

## Database migration status

The standalone Supabase project already has its schema and migration history applied. Before changing the schema, compare local files with the remote migration list. Do not replay migrations against the existing project or apply old Lovable Cloud migrations to a different project.

For a brand-new empty project, apply the complete ordered migration history from `supabase/migrations` using the Supabase CLI and verify the result before connecting the frontend. Do not apply only the three older TRINE Pay migration files from the superseded PR; their contents have been consolidated and extended in the current migration sequence.

Post-migration checks:
- 48 public tables have RLS enabled.
- Verify the current public policy count and run Supabase security/performance advisors.
- Verify storage buckets `chat-attachments`, `deliverables`, and `profile-covers`.
- Verify TRINE AI plan/settings seed records.
- Confirm no production users or marketplace activity were copied as part of the clean start.
- Confirm migration history has no missing or extra versions.

## Render Blueprint

1. In Render, choose **New → Blueprint**.
2. Connect the GitHub repository `TrineCo44/trine-connect`.
3. Select branch `migration/standalone-supabase-clean-start`.
4. Render should detect the root `render.yaml` and propose `trine-payments-backend`.
5. Review the service plan and region before creating it. The Blueprint currently requests the free plan for initial sandbox testing; it is not suitable for production payment uptime.
6. Set `SUPABASE_SERVICE_ROLE_KEY` in Render's secret prompt using the standalone project's server-only secret key. Never commit it or expose it to the browser.
7. Keep automatic deployment disabled until the owner is ready to test a reviewed build.

After the service is created, copy its HTTPS origin and set the frontend's `VITE_PAYMENTS_BACKEND_URL` in the appropriate Vercel environment. Add that exact frontend origin to `CORS_ALLOWED_ORIGINS` in Render if it differs from `APP_URL`. Verify `GET /health` before connecting payment flows.

## Frontend and Supabase environment connections

Configure values in Vercel/Lovable environment settings, not in source code:
- `VITE_SUPABASE_URL`: standalone Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: standalone project's publishable key.
- `VITE_SUPABASE_PROJECT_ID`: standalone project's project reference.
- `SUPABASE_URL`: standalone Supabase URL for server-side functions.
- `SUPABASE_PUBLISHABLE_KEY`: publishable key for server-side clients that need it.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only secret key, never a `VITE_` variable.
- `VITE_PAYMENTS_BACKEND_URL`: Render service HTTPS origin.
- `OPENAI_API_KEY`: optional until TRINE AI is enabled; configure only as a server-side secret.
- `TRINE_AI_MODEL`: optional model selection for the server-side TRINE AI service.

Do not point production at the new project until production environment variables, auth providers, redirect URLs, storage, and a complete acceptance test have all been verified. Preview variables must be configured separately from production variables.

## Identity and authentication connections

- Configure Google OAuth client credentials in Supabase Auth and the matching provider settings.
- Configure the exact site URL and redirect allow-list for the Lovable domain and the active preview domain.
- Configure the Cloudflare Turnstile secret in Supabase Auth CAPTCHA settings; the site key is already present in the frontend.
- Configure Smile ID partner ID and API key in server-side preview secrets; keep its environment set to test and verify the signed callback before considering production.
- Test signup, email verification, password reset, Google sign-in, CAPTCHA rejection, logout, and account deletion with disposable accounts.

## Backend and provider connections

Required for backend sandbox testing:
- `SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY`.
- `APP_URL` and exact `CORS_ALLOWED_ORIGINS`.
- Paymob sandbox public/secret keys, HMAC secret, card and/or wallet integration IDs, public HTTPS webhook URL, HTTPS return URL, and the approved EGP-per-USD conversion value.
- Verify Paymob's callback HMAC field sequence and signed order correlation with a real sandbox webhook from the merchant dashboard.
- Configure `VITE_PAYMENTS_BACKEND_URL` in Vercel Preview only after Render is healthy.

Optional connections:
- `OPENAI_API_KEY` for TRINE AI.
- Resend API key and verified sender for transactional email.
- Trusted scheduler calling `/api/tasks/auto-release` and `/api/tasks/dispatch-email` with the generated `AUTO_RELEASE_SECRET`.
- Smile ID sandbox credentials for identity-verification tests.
- PayPal, Payoneer, and Paymob disbursement onboarding are not connected; automated payout routes remain disabled.

## Financial and legal release gates

Do not enable live Paymob keys or production money movement until all of the following are complete:
1. Implement and test atomic wallet/ledger reversals for refunds, voids, and chargebacks, including the case where the user has already spent the credited balance.
2. Decide the accounting treatment for negative wallet balances, frozen accounts, recovery, and disputes.
3. Confirm whether the 5% client funding fee is refundable in each dispute/cancellation scenario.
4. Verify the Paymob HMAC specification and complete success, failure, duplicate, refund, void, chargeback, amount-mismatch, wrong-integration, and replay sandbox tests.
5. Complete independent financial/accounting and legal review of custody, escrow, consumer disclosures, provider eligibility, and payout restrictions.
6. Verify withdrawals, admin rejection/completion, identity gating, and ledger balance reconciliation in a non-production environment.
7. Complete full client/freelancer acceptance testing before production cutover.

## Current owner connections still required

These are external account/provider steps, not missing UI features:
- Create the Render Blueprint service and add the Supabase server-only secret.
- Configure Vercel production and preview environment variables separately.
- Connect Google OAuth and Supabase Turnstile.
- Connect Smile ID sandbox credentials if KYC is to be tested.
- Connect Paymob sandbox credentials and confirm the conversion rate.
- Connect OpenAI only if TRINE AI is to be tested.
- Connect Resend and a trusted scheduler if transactional email/auto-release is to be enabled.

Never paste secrets into chat, source files, issues, or pull-request descriptions.
