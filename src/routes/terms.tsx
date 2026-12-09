import { useUi } from "@/i18n/ui";
import { createFileRoute } from "@tanstack/react-router";
import { WITHDRAWAL_MIN_USD, WITHDRAWAL_MAX_USD } from "@/lib/finance.constants";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Trine" },
      { name: "description", content: "The rules for using Trine: accounts, escrow, milestones, platform fees, disputes, account visibility and deletion." },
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
      "Freelancers may publish fixed-price service packages showing the scope, price, delivery time and included revisions. A client may buy a package directly without an interview; the package order creates a contract and reserves the package amount in escrow from the client's USD wallet.",
      "Clients may also publish design contests by funding a USD prize and the 5% client platform fee in advance. Freelancers submit a link to their work, and the client selects one winning entry. The winner receives 100% of the published prize. Contest prizes are refunded only where the contest is eligible for cancellation under the contest flow.",
    ],
  },
  {
    h: "4. Escrow, milestones and commission",
    p: [
      "Work is paid through milestones. A client funds a milestone before work begins and the amount is held in escrow. Funds are released to the freelancer after the client approves the delivery.",
      "Clients pay a 5% platform fee when funding a milestone. Freelancers pay 0% platform commission on milestone releases. Any withdrawal processing fee is separate, disclosed before a withdrawal is confirmed, and may apply according to the current fee schedule.",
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
      "Withdrawal requests are available in USD only, from ${{min}} to ${{max}} per request. Amounts above ${{max}} must be split into multiple requests. One 5% processing fee applies across all payout methods. Identity verification is required before a withdrawal can be submitted. Requests are reviewed manually and may be rejected if the details are invalid, in which case the amount returns to your available balance.",
    ],
  },
  {
    h: "7. Prohibited conduct",
    p: [
      "No fraud, fake profiles, off-platform payment requests to avoid commission, harassment, illegal work, or sharing another person's private data. Violations may lead to withheld funds and account termination.",
    ],
  },
  {
    h: "8. Account visibility, sessions and deletion",
    p: [
      "You may temporarily hide your account from public discovery in Settings. While hidden, your client or freelancer profile and service listings are excluded from public discovery and your public profile link is unavailable to other users. You can restore visibility at any time by turning the setting off. Hiding an account does not cancel jobs, contracts, messages, disputes, or payment obligations.",
      "To sign out other devices, Trine sends a one-time verification code to your registered email. Entering the valid code revokes refresh-token sessions on other devices while keeping the current session active. Previously issued access tokens may remain valid until their expiry.",
      "You may request permanent account deletion from Settings. We verify the request using a one-time email code. Deletion is blocked while any wallet balance or escrow amount remains, while a withdrawal or wallet top-up is pending or processing, or while a contract is active or disputed. Withdraw available funds and resolve open work first. Required financial and audit records are retained in a restricted archive where legally required; remaining account data is removed through the deletion process.",
      "The New Seller label is shown for up to 30 days from the creation of the freelancer profile. After that period, it disappears unless the freelancer qualifies for another earned level.",
      "Company details on a client profile are displayed only to users viewing Trine in client account mode. They are not displayed to users in freelancer account mode.",
    ],
  },
  {
    h: "9. Video meetings",
    p: [
      "TRINE may provide private video meetings for the two participants in an active contract through Daily. Only the client and freelancer named on that contract may create, join or end its meeting. Meeting rooms expire automatically, and recording is disabled by TRINE.",
      "Do not record, redistribute, or share another participant's video, audio, screen content, or personal information without their permission and any consent required by law. Users are responsible for their conduct during calls and must not use meetings for harassment, fraud, illegal activity, or attempts to move protected payments off the platform. Daily provides the underlying video service and its service terms also apply.",
    ],
  },
  {
    h: "10. Liability and changes",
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
              <p key={ui(para, { min: WITHDRAWAL_MIN_USD, max: WITHDRAWAL_MAX_USD })} className="mt-2 text-sm leading-relaxed text-muted-foreground">{ui(para)}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
