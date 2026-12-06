import { useUi } from "@/i18n/ui";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Trine" },
      { name: "description", content: "The rules for using Trine: accounts, escrow, milestones, the 10% commission, disputes, and prohibited conduct." },
      { property: "og:title", content: "Terms of Service — Trine" },
      { property: "og:description", content: "The rules for using Trine's escrow-first freelance marketplace." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TermsPage,
});

const SECTIONS: { h: string; p: string[] }[] = [
  {
    h: "1. Accepting these terms",
    p: [
      "By creating a Trine account you agree to these Terms of Service. If you use Trine on behalf of a company, you confirm you are authorised to bind that company.",
    ],
  },
  {
    h: "2. Accounts and verification",
    p: [
      "You must provide accurate information and keep your login credentials secure. Trine may ask for identity verification before releasing funds or raising your trust score.",
      "One person may hold one account. Accounts created to impersonate others, inflate ratings, or evade a suspension will be removed.",
    ],
  },
  {
    h: "3. Jobs, proposals and contracts",
    p: [
      "Clients publish jobs; freelancers submit proposals. When a client accepts a proposal, a contract is created between the two parties. Trine is not a party to that contract and does not employ freelancers.",
    ],
  },
  {
    h: "4. Escrow, milestones and commission",
    p: [
      "Work is paid through milestones. A client funds a milestone before work begins and the amount is held in escrow. Funds are released to the freelancer after the client approves the delivery.",
      "Trine charges a 10% platform commission on released milestone amounts. The commission is shown on every invoice before release.",
    ],
  },
  {
    h: "5. Disputes",
    p: [
      "Either party may raise a dispute on a funded or delivered milestone. Progression is blocked while a dispute is open. Trine reviews the evidence and resolves in favour of the client or the freelancer; the losing party's trust score is reduced.",
    ],
  },
  {
    h: "6. Withdrawals",
    p: [
      "Clients pay a 5% platform fee when funding a milestone, and freelancers pay a separate 5% platform fee when milestone funds are released. Withdrawal requests are available in USD only, from $25 to $500 per request, and carry one 5% processing fee across all payout methods. Identity verification is required before a withdrawal can be submitted. Requests are reviewed manually and may be rejected if the details are invalid, in which case the amount returns to your available balance.",
    ],
  },
  {
    h: "7. Prohibited conduct",
    p: [
      "No fraud, fake profiles, off-platform payment requests to avoid commission, harassment, illegal work, or sharing another person's private data. Violations may lead to withheld funds and account termination.",
    ],
  },
  {
    h: "8. Liability and changes",
    p: [
      "Trine provides the platform \"as is\" and is not liable for the quality of work delivered between users. We may update these terms; material changes will be announced in the app.",
    ],
  },
];

function TermsPage() {
  const ui = useUi();
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">{ui("Terms of Service")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{ui("Last updated")} {new Date().getFullYear()}</p>
      <div className="mt-10 space-y-8">
        {SECTIONS.map((s) => (
          <section key={ui(s.h)}>
            <h2 className="font-display text-lg font-semibold text-primary">{ui(s.h)}</h2>
            {s.p.map((para) => (
              <p key={ui(para)} className="mt-2 text-sm leading-relaxed text-muted-foreground">{ui(para)}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
