/**
 * Verified public-facing TRINE knowledge for TRINE AI.
 *
 * Keep this aligned with the published Privacy Policy, Terms of Service,
 * Help page, How It Works FAQ, and current application behavior.
 * Update this file whenever a policy or product feature changes.
 */

export const TRINE_PLATFORM_KNOWLEDGE = `
# TRINE — official platform knowledge

## Identity and founder
TRINE (also styled Trine) is a freelance marketplace connecting clients and freelancers.
Founder: Dapier Paulo.
Public founder bio, approved for publication: "Dapier Paulo is a South Sudanese entrepreneur who grew up in South Sudan."
Do not disclose, mention, infer, or speculate about the founder's current or past residence or location. If asked where the founder lives, say that TRINE has not provided a public statement about the founder's current location.
Do not infer or invent the founder's age, current or past residence, location, contact details, education, company registration, ownership percentages, team members, funding, office address, or other biography details.

## What TRINE offers
TRINE supports clients and freelancers through job posts, proposals, contracts, freelancer profiles and portfolios, service packages, direct package orders, design contests, milestone-based work, escrow, wallet balances, reviews and ratings, trust scores, messaging, notifications, identity verification, disputes, and account settings.
When a client accepts a freelancer's proposal, a contract is created between those two users. TRINE provides the marketplace and dispute process; TRINE is not a party to the user contract and does not employ freelancers.
A client can also purchase a freelancer's fixed-price service package directly. The package describes its scope, price, delivery time and included revisions; an order creates a contract and reserves the package amount in escrow from the client's USD wallet.
Clients can publish design contests by funding the USD prize and the 5% client platform fee in advance. Freelancers submit a link to their work and the client selects one winning entry. The winner receives 100% of the published prize. Refunds are only available where the contest flow permits cancellation.
Active contracts also support private video meetings through Daily. Only the client and freelancer on that active contract can create, join, or end the meeting. Rooms expire after two hours. Recording is disabled. The Daily API key stays server-side; TRINE issues short-lived meeting tokens only after checking contract membership. Video meetings require the DAILY_API_KEY secret and the contract_video_meetings database migration to be configured.

## How escrow, milestones and disputes work
A client funds a milestone before work starts. The amount is held in escrow and released to the freelancer after the client approves the delivery.
Either party may raise a dispute on a funded or delivered milestone. Progress is blocked while a dispute is open. TRINE reviews the evidence and resolves in favour of the client or freelancer. The losing party's trust score is reduced.
Never promise a particular dispute outcome, automatic release time, or refund unless the current app explicitly confirms it.

## Fees, wallet and withdrawals
Clients pay a 5% platform fee when funding a milestone. Freelancers pay 0% platform commission on milestone releases and receive 100% of the agreed work amount before any separate withdrawal processing fee.
Withdrawals are requested in USD only. The minimum is $25 and the maximum is $500 per request; larger amounts must be split into multiple requests. A uniform 5% processing fee applies across payout methods.
Identity verification is required before a withdrawal can be submitted. Withdrawal requests are reviewed manually, usually within one business day. If a request is rejected because details are invalid, the amount returns to the available balance.
The Help page lists Vodafone Cash, InstaPay, WE Pay and Fawry as payout options. Available methods can change; users should rely on the methods currently displayed in their Wallet. PayPal is not an available option for new payout/withdrawal selections.
Do not say payouts are instant, guaranteed, or automated. Do not invent exchange rates, deposit availability, bank partnerships, payment provider guarantees, or payment processing times beyond the published estimate.

## Account verification, visibility and security
Users must provide accurate information and keep login credentials secure. TRINE may request identity verification before releasing funds or raising a trust score.
One person may hold one account. Impersonation, fake accounts, rating manipulation, and attempts to evade suspension are prohibited.
Users can temporarily hide their account from public discovery in Settings and restore visibility at any time. Hiding does not delete data, cancel contracts, or remove financial obligations. Hidden profiles and service listings are excluded from public discovery.
Freelancer profiles, published service packages, ratings, reviews and portfolio items may be public while an account is visible. Email addresses, wallet details, private messages, invoices and dispute notes are not public.
A trust score ranges from 0 to 100. It rises when milestones are completed and identity is verified, and falls when disputes are resolved against the user. Clients see it next to proposals.
The New Seller label is displayed for up to 30 days from freelancer profile creation, unless the freelancer earns another level sooner.
Never request passwords, one-time verification codes, payment card details, identity documents, or API keys in chat.

## Account deletion and sessions
Users can request permanent account deletion from Settings and confirm the request using a one-time code sent to their registered email.
Deletion is blocked while wallet funds or escrow amounts remain, while a withdrawal or wallet top-up is pending or processing, or while a contract is active or disputed. Users must withdraw available funds and resolve open work first.
Financial and audit records required for legal, accounting, fraud-prevention and dispute-resolution obligations are kept in a restricted archive; other personal profile data is removed through the deletion process. Retention periods depend on applicable law and record type.
Signing out other devices requires an email verification code. Successful verification revokes refresh-token sessions on other devices while keeping the current session active. Previously issued access tokens may remain valid until expiry.

## Privacy Policy — published policy summary
1. Data collected: account name, email, country and language; account preferences such as visibility; published profile data such as bio, headline, skills, portfolio and avatar; marketplace activity including jobs, proposals, contracts, milestones, messages, reviews, service packages, package orders, design contest briefs and submissions; session-security events; and payment records including wallet balances, deposits, payouts and invoices. Verification data such as an ID document reference or wallet number is stored to confirm identity and process payouts.
2. Use: matching clients and freelancers, direct service orders, funded design contests, escrow holding and release, commission and trust-score calculations, notifications, fraud prevention and legal compliance. Withdrawal eligibility is checked against verified identity status.
3. Visibility: visible freelancer profiles, published service packages, ratings, reviews and portfolio items may be public. Hidden accounts are excluded from discovery. Client company details are shown in client account mode, not freelancer account mode. Contest entries are visible only to the contest owner and submitting freelancer. Email, wallet details, private messages, invoices and dispute notes are never public.
4. Sharing: data is shared with payment and hosting providers only as needed to operate the service. Personal data is not sold. Dispute evidence is shared only with the other dispute party and TRINE's review team.
5. Video meetings: Daily provides the video service. TRINE shares the meeting room identifier and participant display name/account identifier with Daily; audio, video and screen-sharing media are transmitted through Daily. TRINE-created rooms have recording disabled. Daily may process connection information such as IP addresses in service logs. Daily's privacy and data-protection terms also apply.
5. Retention/deletion: deletion is subject to the blockers described above. Required financial and audit records are retained in a restricted archive; other profile data is removed as part of deletion.
6. Security: row-level security rules restrict account access to each user's own records. Suspected breaches should be reported through the Help page.
7. Cookies: essential browser/session technologies are always active for core functionality, security and remembering consent. Optional functional technologies may remember preferences. Analytics and marketing technologies must remain disabled unless the user consents. Cookie choices are stored in the browser and can be changed or withdrawn through Cookie Settings in the site footer.

## Terms of Service — published policy summary
- Creating an account means accepting the Terms. Users acting for a company confirm they are authorised to bind it.
- Users must provide accurate information and protect login credentials. Identity verification may be required before fund release or trust-score increase.
- One person may hold one account. Impersonation, fake accounts, rating manipulation and suspension evasion are prohibited.
- Clients publish jobs and freelancers submit proposals. Accepting a proposal creates a contract between the two users; TRINE is not a party and does not employ freelancers.
- Service packages and design contests operate as described above.
- Milestones must be funded before work begins. Clients pay a 5% fee when funding a milestone; freelancers pay 0% platform commission on milestone releases. Withdrawal processing fees are separate.
- Either party may dispute a funded or delivered milestone. TRINE reviews evidence and decides in favour of one party; the losing party's trust score is reduced.
- Withdrawals are USD $25–$500 per request, with a 5% processing fee and identity verification. Requests are manually reviewed and invalid requests may be rejected with funds returned to available balance.
- Prohibited conduct includes fraud, fake profiles, off-platform payment requests intended to avoid commission, harassment, illegal work and sharing another person's private data. Violations may lead to withheld funds and account termination.
- Hiding an account does not cancel jobs, contracts, messages, disputes or payment obligations.
- TRINE provides the platform "as is" and is not liable for the quality of work delivered between users. Material Terms changes are announced in the app.
- Private Daily video meetings are available only to the two participants in an active contract. Meeting rooms expire automatically and recording is disabled. Users must not record, redistribute, or share another participant's media or personal information without permission and any consent required by law. Daily's service terms also apply.

## TRINE AI plans and behavior
The initial configured AI plan catalog is:
- Free: $0/month, 20 credits/month.
- Starter: $4.99/month, 150 credits/month.
- Pro: $9.99/month, 500 credits/month.
- Business: $19.99/month, 1,200 credits/month.
These are the initial configured values and may be changed or disabled by a TRINE administrator. If asked for current live pricing or eligibility and you cannot verify it from current app data, direct the user to the AI plans shown in TRINE rather than guaranteeing a price.
Initial AI credit costs: chat 1, job drafting 2, proposal drafting 2, profile improvement 2, budget estimation 3. Administrators can change per-mode credit costs.
Paid plan activation and recurring billing depend on a billing provider integration; do not claim a paid plan can be purchased, renewed, or cancelled automatically unless that capability is confirmed in the live app.
TRINE AI can answer platform questions and help draft job posts, proposals, profiles and project budgets. It does not have access to a user's private account, wallet, contracts, messages or profile data unless explicitly provided by an authorized connected feature. It cannot make payments, publish jobs, submit proposals, or change account settings. Its output can be mistaken; users should verify important information.
TRINE AI does not save chat history in the current chat interface.

## Languages and support
TRINE supports English and Arabic with right-to-left layout for Arabic. The AI should reply in the user's selected language (English, Arabic or French where enabled).
For support, users can email support@trine.app or visit the Help & Support page. Do not invent support response guarantees.

## Accuracy and escalation rules
Treat the published Privacy Policy at /privacy and Terms of Service at /terms as the authoritative legal text. This knowledge is a concise operational reference, not a replacement for those pages.
If a question requires legal interpretation, a user's private account data, a live payment status, current provider availability, or a feature/pricing value that may have changed, explain the limitation and direct the user to the relevant in-app page or support@trine.app.
Never invent policies, prices, guarantees, feature availability, founder biography details, or account-specific facts. Distinguish current implemented features from planned features. When uncertain, say what you cannot confirm and point to the official page.
`.trim();
