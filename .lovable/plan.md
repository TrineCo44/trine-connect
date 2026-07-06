# Trine — Full MVP Scaffold Plan

A mobile-first bilingual (Arabic RTL + English) freelance marketplace with Stripe-based escrow, milestone payments, and 10% platform commission (5% client + 5% freelancer).

## Design direction (proposed)

Since you didn't specify one, I'll commit to a distinctive direction — tell me if you want something different:

- **Vibe:** modern, trustworthy, warm — inspired by fintech clarity (Wise) crossed with marketplace warmth (Fiverr, but less loud). Not another purple/indigo SaaS.
- **Palette:** deep teal primary (`oklch(0.45 0.09 195)`), warm sand background (`oklch(0.97 0.015 85)`), sunset coral accent (`oklch(0.68 0.17 35)`), ink foreground.
- **Type:** `Cairo` for Arabic + display, `Inter` for Latin body. Both handle AR/EN gracefully.
- **Feel:** generous spacing, rounded-2xl cards, soft shadows, subtle motion on job cards and milestone progress.

## Stack decisions

- **Lovable Cloud** (Supabase under the hood) — auth, DB, storage, RLS, realtime for chat.
- **Stripe Payments (built-in)** — Connect-style escrow via PaymentIntents with manual capture / transfers. Real money flow; Egypt-friendly for card acceptance, extendable to Gulf.
- **i18n:** `react-i18next` + `dir="rtl|ltr"` toggled at `<html>` level. All UI strings in JSON dictionaries.
- **Realtime chat:** Supabase Realtime on a `messages` table.

## Scope of this first build (MVP scaffold)

Shallow-but-end-to-end. Every flow works; polish and edge cases follow.

### 1. Auth & profiles
- Email/password + Google sign-in.
- Onboarding chooses role: **Client** or **Freelancer** (a user can be both).
- Freelancer profile: display name, bio, skills (tags), hourly rate, portfolio links, avatar, ID-verification status (flag only, no KYC provider yet).
- Client profile: display name, company (optional), avatar.
- Roles stored in a separate `user_roles` table (`admin`, `client`, `freelancer`) with `has_role()` security-definer function.

### 2. Jobs
- Client posts a job: title, description, category, budget (fixed or hourly), currency (EGP default, USD/AED/SAR/KES/NGN selectable), deadline, attachments.
- Public jobs feed with search + category filter.
- Job detail page.

### 3. Bids / proposals
- Freelancers submit a proposal: cover letter, bid amount, delivery days, optional milestone breakdown.
- Client sees all proposals, can shortlist, message, and accept one.
- Accepting a proposal creates a **Contract**.

### 4. Contracts & milestones
- Contract has milestones (amount, description, due date, status: `pending → funded → submitted → approved → released` or `disputed`).
- Supports single-milestone (upfront + delivery) or multi-milestone flows.

### 5. Escrow payments (Stripe)
- Client funds a milestone → Stripe PaymentIntent (client pays milestone + 5% client fee).
- Funds held on platform.
- Freelancer marks milestone as submitted → client approves.
- On approval: 95% of milestone released to freelancer (Stripe transfer to their connected account), 10% total retained as platform commission.
- Refund path on dispute resolution.
- Server-side webhook for Stripe events.

### 6. Messaging
- 1:1 thread per contract (and per active proposal).
- Supabase Realtime subscription; text messages + file attachments (Supabase Storage).

### 7. Reviews
- After a contract completes, both sides leave 1–5 star rating + comment.
- Aggregate rating on profile.

### 8. Disputes
- Either party can open a dispute on a funded/submitted milestone.
- Freezes release. Admin resolves (release, refund, or split).

### 9. Admin dashboard (`/admin`, gated by `admin` role)
- KPIs: GMV, commission collected, active contracts, open disputes.
- Tables: users, jobs, contracts, transactions, disputes.
- Dispute resolution actions.

### 10. Trust & legitimacy
- Verified badge on profile (admin-toggled placeholder for future KYC).
- Contract PDF generation (simple HTML → print view for MVP).
- Transaction history per user.

### 11. i18n / RTL
- Language switcher in header, persisted to profile + localStorage.
- Full AR + EN dictionaries for all shipped screens.
- `dir` attribute flips; Tailwind logical properties (`ps-*`, `pe-*`, `text-start`) used throughout.

## Technical structure

- Routes under `src/routes/`:
  - Public: `/`, `/jobs`, `/jobs/$jobId`, `/freelancers`, `/freelancers/$id`, `/auth`, `/how-it-works`
  - Authenticated (`_authenticated/`): `/dashboard`, `/jobs/new`, `/contracts`, `/contracts/$id`, `/messages`, `/messages/$threadId`, `/profile`, `/wallet`
  - Admin (`_authenticated/_admin/`): `/admin`, `/admin/disputes`, `/admin/users`, `/admin/transactions`
- Server functions in `src/lib/*.functions.ts` for all data mutations.
- Stripe webhook at `src/routes/api/public/webhooks/stripe.ts` (signature-verified).
- Migrations for: `profiles`, `user_roles`, `freelancer_profiles`, `jobs`, `proposals`, `contracts`, `milestones`, `transactions`, `messages`, `message_threads`, `reviews`, `disputes`, `stripe_accounts`. RLS on every table.

## What's deferred (call out for later turns)

- Real KYC/ID verification integrations (Onfido/Persona).
- Fawry / Vodafone Cash / mobile money — placeholder in wallet UI; needs separate business account.
- Advanced search (Algolia/Meilisearch).
- Push notifications, email digests.
- Multi-currency FX conversion (we store currency per contract; conversion is manual).
- Legal PDF contracts with e-signatures (Docusign) — MVP uses printable HTML.
- Mobile app wrappers.

## What I need from you before building

1. **Approve this plan** (or edit scope).
2. I'll enable **Lovable Cloud** and **Stripe Payments** as the first step — both require your confirmation via forms.
3. Confirm the proposed **design direction** (teal/sand/coral, Cairo+Inter) or send references.

Reply "go" (with any tweaks) and I'll start.