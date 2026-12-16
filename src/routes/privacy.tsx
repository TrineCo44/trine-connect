import { useUi } from "@/i18n/ui";
import { createFileRoute } from "@tanstack/react-router";
import { WITHDRAWAL_MIN_USD, WITHDRAWAL_MAX_USD } from "@/lib/finance.constants";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Trine" },
      { name: "description", content: "What data Trine collects, how escrow and verification data is used, who can see your profile, and how to request deletion." },
      { property: "og:title", content: "Privacy Policy — Trine" },
      { property: "og:description", content: "How Trine collects, uses and protects your data." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

const SECTIONS: { h: string; p: string[] }[] = [
  {
    h: "1. Data we collect",
    p: [
      "Account data (name, email, country, language), account preferences such as visibility, profile data you publish (bio, headline, skills, portfolio, avatar), marketplace activity (jobs, proposals, contracts, milestones, messages, reviews, service packages, package orders, design contest briefs and contest submissions), session-security events, and payment records (wallet balances, deposits, payouts, invoices).",
      "Verification data such as an ID document reference or wallet number is stored only to confirm identity and process payouts.",
    ],
  },
  {
    h: "2. How we use it",
    p: [
      "To match clients with freelancers, create direct service orders, manage funded design contests, hold and release escrow funds, calculate commission and trust scores, deliver notifications, prevent fraud, and comply with legal obligations.",
      "Withdrawal eligibility is checked against your verified identity status. Withdrawal requests use USD, range from ${{min}} to ${{max}} per request. Amounts above ${{max}} must be split into multiple requests, and a uniform 5% processing fee applies regardless of payout method.",
    ],
  },
  {
    h: "3. What others can see",
    p: [
      "Freelancer profiles, published service packages, ratings, reviews and portfolio items may be public while the account is visible. Hidden accounts are excluded from public discovery and their public profile is unavailable to other users. Client company details are shown only to users in client account mode, not freelancer account mode. Contest entries are visible only to the contest owner and the freelancer who submitted them. Your email, wallet details, private messages, invoices and dispute notes are never public.",
    ],
  },
  {
    h: "4. Sharing",
    p: [
      "We share data with payment and hosting providers strictly to run the service. We never sell personal data. Dispute evidence is shared only with the other party in the dispute and our review team.",
    ],
  },
  {
    h: "5. Retention and deletion",
    p: [
      "You can start account deletion from Settings after confirming the request with a one-time code sent to your registered email. Deletion is blocked while wallet funds or escrow amounts remain, while a withdrawal or wallet top-up is pending or processing, or while a contract is active or disputed. You must withdraw available funds and resolve open work first. We preserve the financial and audit records needed for legal, accounting, fraud-prevention and dispute-resolution obligations in a restricted archive; other personal profile data is removed as part of deletion. Retention periods depend on applicable law and the type of record.",
    ],
  },
  {
    h: "6. Account visibility and session security",
    p: [
      "You can temporarily hide your account from discovery and restore it at any time in Settings. Hiding your account does not delete information, cancel contracts, or remove financial obligations. When you request sign-out of other devices, we send a one-time code to your registered email and revoke the other refresh-token sessions after successful verification. Access tokens already issued may remain valid until they expire.",
      "The New Seller label is displayed for up to 30 days from the creation of a freelancer profile, unless the freelancer earns another level sooner.",
    ],
  },
  {
    h: "7. Security",
    p: [
      "Access to data is protected by row-level security rules so each account can reach only its own records. Report any suspected breach through the Help page immediately.",
    ],
  },
  {
    h: "8. Cookies and similar technologies",
    p: [
      "TRINE uses essential browser storage and session technologies to keep core features working, protect accounts, and remember your cookie consent choice. These technologies are always active because they are necessary to provide the service securely.",
      "Optional functional technologies can remember choices such as language and interface preferences. Analytics and marketing technologies are optional and must remain disabled unless you give consent. TRINE must check the relevant consent category before initializing any optional analytics or marketing integration.",
      "Your optional choices are stored in this browser so we can respect them on future visits. You can change or withdraw your choices at any time using Cookie Settings in the site footer. Clearing browser storage may cause the consent banner to appear again.",
    ],
  },
  {
    h: "9. TRINE Pay and payment information",
    p: [
      "TRINE Pay is the payment-orchestration and transaction-record layer within the marketplace. TRINE may record payment requests, provider references, transaction statuses, wallet accounting entries, payout requests, fees, refunds and dispute adjustments so users can view an auditable payment history. These internal records are bookkeeping records; a wallet balance or ledger entry is not a bank deposit, stored-value account, or proof that funds are held in a segregated account.",
      "Where a payment method is enabled, the actual card processing, custody, settlement, escrow holding or payout is performed by the relevant third-party payment provider or other appropriately licensed financial institution under its own terms and privacy notice. TRINE does not itself issue cards, accept deposits as a bank, or provide regulated e-money services. Payment methods and countries may be unavailable until provider onboarding, legal review and operational approval are complete.",
      "To initiate and reconcile a payment, TRINE may share the minimum necessary information with the selected provider, including your name, contact details, identity-verification status, transaction amount and currency, payment reference, and payout destination. Providers may independently collect additional information and use it for identity checks, sanctions screening, fraud prevention, payment processing, dispute handling and legal compliance.",
      "TRINE receives and stores payment status messages, provider transaction identifiers, limited event details, and records needed to reconcile payments and investigate errors, chargebacks or suspected fraud. A browser redirect or screenshot alone is not treated as confirmation that a payment succeeded; payment status must be confirmed through the provider's authenticated server-to-server process.",
      "Payment and ledger records are access-controlled and retained for accounting, fraud prevention, customer support, dispute resolution and legal compliance. We do not store full card numbers or card security codes in TRINE's application database. Card details, when supported, must be entered through the provider's secure checkout or tokenization flow.",
    ],
  },
];

function PrivacyPage() {
  const ui = useUi();
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">{ui("Privacy Policy")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{ui("Last updated")} {new Date().getFullYear()}</p>
      <div className="mt-10 space-y-8">
        {SECTIONS.map((s) => (
          <section key={ui(s.h)}>
            <h2 className="font-display text-lg font-semibold text-primary">{ui(s.h)}</h2>
            {s.p.map((para) => (
              <p key={ui(para)} className="mt-2 text-sm leading-relaxed text-muted-foreground">{ui(para, { min: WITHDRAWAL_MIN_USD, max: WITHDRAWAL_MAX_USD })}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
