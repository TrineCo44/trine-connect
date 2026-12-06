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
      "Account data (name, email, country, language), profile data you publish (bio, headline, skills, portfolio, avatar), marketplace activity (jobs, proposals, contracts, milestones, messages, reviews, service packages, package orders, design contest briefs and contest submissions), and payment records (wallet balances, deposits, payouts, invoices).",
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
      "Freelancer profiles, published service packages, ratings, reviews and portfolio items are public. Contest entries are visible only to the contest owner and the freelancer who submitted them. Your email, wallet details, private messages, invoices and dispute notes are never public.",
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
      "Financial records are retained as long as legally required. You can request account deletion from Support; we remove your profile and personal data and keep only anonymised transaction records.",
    ],
  },
  {
    h: "6. Security",
    p: [
      "Access to data is protected by row-level security rules so each account can reach only its own records. Report any suspected breach through the Help page immediately.",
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
