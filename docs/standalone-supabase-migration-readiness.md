# TRINE standalone Supabase migration readiness report

Updated: 2026-12-10

## Current status

**Prepared for owner testing; not merged or released to production.**

- Frontend: Lovable/TanStack Start app retained.
- Backend database/auth: new standalone Supabase project `lnamswpqaihzdhnlyfyw` (Frankfurt).
- Migration branch: `migration/standalone-supabase-clean-start`.
- Draft review: [PR #81](https://github.com/TrineCo44/trine-connect/pull/81).
- Vercel preview: [Open current preview](https://trine-connect-git-migrati-62ee5d-trinecoservices-3098s-projects.vercel.app).
- Latest verified preview deployment: READY, commit `a3235b8a62690e32f71aeb3e1af06296a4fe4692`. This preview is behind the newest Paymob concurrency-hardening commits; those latest commits have GitHub CI checks running and need a fresh Vercel preview before browser acceptance testing.
- Latest GitHub Actions build, backend syntax check, and TypeScript check: SUCCESS.

## Database verification

- 42 public tables; RLS enabled on all 42.
- 75 public RLS policies.
- 83 remote migration versions; all 83 have matching local migration files.
- 0 auth users and 0 profiles, consistent with the approved clean-start plan.
- TRINE AI seed data retained: 4 plans and 1 settings row.
- Storage buckets created: private chat attachments, private deliverables, public profile covers.
- Critical Supabase issues: none.
- Health issues: none.
- Security linter still reports authenticated SECURITY DEFINER RPCs that are intentionally used by signed-in flows; each reviewed RPC denies anonymous execution and performs its own user/role/ownership checks. The admin dispute resolver is service-role only.
- Performance warnings remain for older RLS policy expressions and multiple permissive policies; these are optimization warnings, not critical security findings.

## Code and workflow hardening

- Updated app environment to the standalone Supabase project.
- Replaced Lovable OAuth broker use with direct Supabase Google OAuth.
- Kept service-role operations server-only; verified no service-role key is committed in the app environment file or example.
- Protected wallet, escrow, withdrawal, proposal, profile, review, and invoice write paths.
- Enforced 5% client fee and 0% freelancer commission for milestone, auto-release, contest, and invoice paths.
- Added atomic/idempotent withdrawal and Paymob top-up handling. Paymob checkout claims are serialized with a database advisory lock to prevent concurrent duplicate intention creation.
- Paymob checkout secrets are not readable by authenticated clients and are cleared after a successful credit.
- Paymob webhook validates HMAC, configured integration, currency, and exact expected amount. Live Paymob key prefixes are explicitly blocked in code until refund/chargeback reconciliation is implemented and verified.
- Added basic per-user throttling for payment-intention requests.
- Added admin dispute review and resolution: release escrow or refund escrow, optionally refund the 5% client fee, with a required resolution note and notifications to both parties.
- Regenerated TypeScript database types and added English/Arabic wallet transaction labels.
- Latest CI reports 0 high/critical runtime dependency vulnerabilities and 0 high/critical backend dependency vulnerabilities; 4 moderate findings remain in the full dependency tree.

## Owner actions still required

1. **Authentication providers and CAPTCHA:** add Google OAuth client credentials in Supabase Auth provider settings. Configure the Cloudflare Turnstile secret in Supabase Auth CAPTCHA settings (the site key is already in the frontend). Add the Vercel preview branch alias to the Supabase Auth redirect allow-list if testing sign-in on Vercel:
   `https://trine-connect-git-migrati-62ee5d-trinecoservices-3098s-projects.vercel.app/**`.
2. **Secret verification:** confirm in Vercel Preview that `SUPABASE_SERVICE_ROLE_KEY` contains the new project's `sb_secret_...` key. Its value is intentionally hidden from the assistant.
3. **TRINE AI:** add `OPENAI_API_KEY` as a server-side secret if AI features should be tested; the ChatGPT subscription does not include OpenAI API usage.
4. **Payment backend:** deploy the separate `backend/` service to Railway/Render (or another Node host), then set its server-only Supabase key, APP_URL/CORS allow-list, and `VITE_PAYMENTS_BACKEND_URL` in Vercel Preview.
5. **Paymob sandbox:** obtain merchant sandbox credentials, configure EGP-per-USD rate, notification URL and redirect URL, then test successful, failed, duplicate, refund and chargeback events. Refund/chargeback wallet reversal is not implemented; live Paymob keys are hard-blocked in the backend until that feature is complete.
6. **Email and scheduled jobs:** add Resend API/from-email credentials and configure trusted hourly auto-release and email-dispatch scheduler calls. These are not active yet.
7. **Dispute policy:** decide whether the 5% client platform fee is refunded when a dispute is resolved in the client's favor. The admin UI exposes this as an explicit choice for now.
8. **End-to-end test pass:** create fresh test client/freelancer accounts and test signup, OAuth, profiles, job posting, proposals, contracts, funding, delivery/revisions, disputes, release/refund, reviews, chat/file access, AI credits, withdrawals, and account deletion.

## Intentionally not done

- No old auth users or marketplace activity imported.
- Original Lovable Cloud project left untouched.
- Migration branch is not merged.
- Draft PR #81 is not merged.
- Production deployment/domain not changed.
- Automated provider payouts are disabled; withdrawals remain admin-reviewed.
- Live Paymob payments must remain disabled until refunds/chargebacks are safely reconciled.
