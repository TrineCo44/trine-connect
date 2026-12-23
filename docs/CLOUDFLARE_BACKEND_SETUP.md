# TRINE backend on Cloudflare Workers

This is an alternative deployment target for the existing Express payment API. The Render deployment remains available and is not changed.

## Architecture
- Lovable remains the frontend.
- Supabase remains the database, auth and storage provider.
- Cloudflare Workers hosts the Express API through Cloudflare's Node HTTP server adapter.
- The existing Node entrypoint (src/server.js) remains available for Render/local Node hosting.

## Cloudflare Workers Build settings
Connect GitHub repository TrineCo44/trine-connect to Workers Builds and select branch migration/standalone-supabase-clean-start.
- Root directory: backend
- Build command: npm ci
- Deploy command: npx wrangler deploy
- Configuration file: wrangler.toml
- Use Node.js 22 or newer.

## Required bindings and secrets
The non-secret APP_URL and SUPABASE_URL are declared in wrangler.toml.
Add these as Worker secrets in Cloudflare Dashboard → Workers & Pages → trine-payments-backend → Settings → Variables and Secrets:
- SUPABASE_SERVICE_ROLE_KEY — the Supabase project's server-only secret key. Never put it in source control or browser code.
- AUTO_RELEASE_SECRET — generate a long random value. It protects internal automation endpoints.
Do not add live Paymob keys; live payments remain disabled pending refund and chargeback reconciliation.

## Frontend connection
After deployment, copy the workers.dev URL and set VITE_PAYMENTS_BACKEND_URL in the frontend deployment environment to that URL. Add the exact frontend origin to CORS_ALLOWED_ORIGINS if it differs from APP_URL.

## Verification
- Open https://<worker-name>.<account-subdomain>.workers.dev/health; expect JSON { status: ok }.
- Verify unauthenticated payment requests are rejected.
- Test payment-intention creation and webhook handling only with Paymob sandbox credentials.
- Do not enable live payments until refund, void, chargeback and ledger reversal behavior has been implemented and independently tested.

## Runtime caveats
Cloudflare Workers are not a continuously running Node server. The Express adapter bridges incoming requests to the Worker runtime. In-memory rate-limit state is ephemeral and is not a reliable distributed rate limiter; use a durable shared rate-limit service before production traffic. Test the complete backend on Workers before routing real users to it.