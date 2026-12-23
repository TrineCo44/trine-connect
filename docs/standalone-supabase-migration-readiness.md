# TRINE standalone Supabase migration readiness report

Updated: 2026-12-10

## Current status

**Prepared for owner testing; not merged or released to production.**

- Frontend: Lovable/TanStack Start app retained.
- Backend database/auth: standalone Supabase project `lnamswpqaihzdhnlyfyw` (Frankfurt).
- Migration branch: `migration/standalone-supabase-clean-start`.
- Draft review: [PR #81](https://github.com/TrineCo44/trine-connect/pull/81).
- Separate payment-foundation PR: [PR #79](https://github.com/TrineCo44/trine-connect/pull/79) remains open and unmerged. Its core TRINE Pay schema, ledger, withdrawal, escrow, webhook, legal-copy and admin-monitoring changes have been ported into this migration branch and adapted; do not merge PR #79 separately on top of PR #81.
- Vercel preview: [Open current preview](https://trine-connect-git-migrati-62ee5d-trinecoservices-3098s-projects.vercel.app).
- Latest verified Vercel preview is READY at commit `350551abdebe6c63367c2cc501407a1bc4a45eb4`. It is behind the latest passing CI commit `8fca1eecbebd6168a10f97b339ccd20475192373`; a fresh preview is required for final browser acceptance testing.
- GitHub Actions now includes frontend build, TypeScript check, backend JavaScript syntax check, dependency audit, and Paymob HMAC unit tests.

## Database verification

- 48 public tables; RLS enabled on all 48.
- 75 public RLS policies.
- 98 remote migration versions; all 98 have matching local migration files.
- 0 auth users and 0 profiles, consistent with the approved clean-start plan.
- TRINE AI seed data retained: 4 plans and 1 settings row.
- Storage buckets: private chat attachments (50 MB), private deliverables (50 MB), public profile covers (5 MB).
- TRINE Pay tables now include payment providers, payment intents, provider events, ledger accounts, ledger entries and ledger journals.
- Critical Supabase issues: none.
- Health issues: none.
- Security linter still reports authenticated SECURITY DEFINER RPCs intentionally used by signed-in flows; anonymous execution is denied for the reviewed finance/admin functions. The server-only payment, withdrawal, escrow and dispute resolvers are restricted to service_role.
- RLS `auth.uid()` init-plan warnings and the duplicate withdrawal index were fixed. Remaining performance warnings are for multiple permissive policies on a small set of tables; these are optimization warnings, not critical security findings. Twelve SECURITY DEFINER functions remain callable by authenticated users because their application flows require it; all twelve deny anon execution and enforce user/role checks internally.

## Code and workflow hardening

- Frontend and server environment now point to the standalone Supabase project; no old auth users or marketplace activity were imported.
- Lovable OAuth broker use was removed; Google login now uses Supabase OAuth directly.
- Service-role operations are server-only. No service-role key is committed in the app environment file or example.
- Wallet, escrow, withdrawal, proposal, profile, review, invoice and payment write paths are protected.
- Fee rules are aligned: 5% client platform fee and 0% freelancer commission across milestones, direct service orders, design contests, release, auto-release and invoices.
- TRINE Pay uses balanced double-entry ledger journals for Paymob top-ups, milestone funding/release, service orders, contest funding/awards/cancellations, mutual contract cancellation, withdrawals and dispute resolutions.
- Paymob top-ups use a per-user database advisory lock, one-pending-top-up rule, idempotency keys, a TRINE payment-intent record and a signed Paymob order ID for webhook correlation.
- Paymob webhook verification checks the HMAC, signed order ID, configured integration, currency and exact expected amount. Provider events are recorded and duplicate credits are blocked.
- Paymob checkout secrets are not readable by authenticated clients and are cleared after successful ledger credit.
- Live Paymob key prefixes are explicitly blocked in code until refund/chargeback reconciliation is implemented and verified.
- Automated provider payouts remain disabled. Withdrawal requests are reserved atomically, charged a disclosed 5% processing fee, and reviewed manually by admins.
- Admin dashboard now includes read-only TRINE Pay monitoring for providers, payment intents, webhook events and ledger journals, plus the dispute-resolution queue.
- PayPal and un-tokenized card withdrawals are hidden from the new payout UI.
- English/Arabic wallet labels, TRINE Pay legal disclosures and TRINE AI payment knowledge are updated.
- Latest CI passed on commit `8fca1eecbebd6168a10f97b339ccd20475192373`: frontend build, TypeScript check, backend syntax check and Paymob HMAC unit tests all passed. Dependency audit: 0 high/critical runtime vulnerabilities and 0 high/critical backend vulnerabilities; 4 moderate findings remain in the full dependency tree. A rollback-only SQL integration test also verified one-time Paymob wallet credit, a balanced ledger journal, duplicate-webhook idempotency and checkout-secret clearing; all test rows were rolled back.

## Owner actions still required

1. **Authentication providers and CAPTCHA:** add Google OAuth client credentials in Supabase Auth provider settings. Configure the Cloudflare Turnstile secret in Supabase Auth CAPTCHA settings (the site key is already in the frontend). Add the Vercel preview branch alias to the Supabase Auth redirect allow-list if testing sign-in on Vercel:
   `https://trine-connect-git-migrati-62ee5d-trinecoservices-3098s-projects.vercel.app/**`.
2. **Secret verification:** confirm in Vercel Preview that `SUPABASE_SERVICE_ROLE_KEY` contains the new project's `sb_secret_...` key. Its value is intentionally hidden from the assistant.
3. **TRINE AI:** add `OPENAI_API_KEY` as a server-side secret if AI features should be tested; ChatGPT subscription access does not include OpenAI API usage.
5. **Payment backend:** deploy the separate `backend/` Node service to Railway/Render (or another host), then set its server-only Supabase key, APP_URL/CORS allow-list, and `VITE_PAYMENTS_BACKEND_URL` in Vercel Preview.
6. **Paymob sandbox:** obtain merchant sandbox credentials, confirm the EGP-per-USD conversion rate, configure the public notification and redirect URLs, and test successful, failed, duplicate, refund and chargeback events. Live Paymob keys are blocked until reversal handling is implemented.
7. **Email and scheduled jobs:** add Resend API/from-email credentials and configure trusted hourly auto-release and email-dispatch scheduler calls. These are not active yet.
8. **Fee-refund policy:** approve whether the 5% client fee is refunded in each case. Current behavior returns unspent escrow/prize on mutual-contract or contest cancellation without refunding the original fee; an admin may optionally refund the 5% fee when resolving a milestone dispute in the client's favor. The Terms should state the final approved policy.
9. **End-to-end test pass:** create fresh test client/freelancer accounts and test signup, Google OAuth, Turnstile, profiles, jobs, proposals, contracts, funding, delivery/revisions, disputes, releases/refunds, reviews, chat/file access, AI credits, withdrawals and account deletion.
10. **PR reconciliation:** review draft PR #81. PR #79's core payment foundation has been ported; do not merge both branches independently. Once PR #81 is reviewed and approved, PR #79 can be closed as superseded if no remaining unique changes are needed.

## Intentionally not done

- No old auth users or marketplace activity imported.
- Original Lovable Cloud project left untouched.
- Migration branch is not merged.
- Draft PR #81 is not merged; PR #79 is also unmerged.
- Production deployment/domain not changed.
- Payment/automation backend not hosted yet.
- Automated provider payouts are disabled; withdrawals remain admin-reviewed.
- Live Paymob payments are hard-blocked until refund/chargeback reconciliation is implemented.
