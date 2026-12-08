import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { LifeBuoy, Mail, ShieldCheck, Wallet } from "lucide-react";
import { WITHDRAWAL_MIN_USD, WITHDRAWAL_MAX_USD } from "@/lib/finance.constants";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help & Support — Trine" },
      { name: "description", content: "Answers about escrow, milestones, commission, withdrawals, disputes and verification on Trine — plus how to reach support." },
      { property: "og:title", content: "Help & Support — Trine" },
      { property: "og:description", content: "Answers about escrow, milestones, withdrawals and disputes on Trine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HelpPage,
});

const FAQS: { q: string; a: string }[] = [
  { q: "How does escrow work on Trine?", a: "A client funds a milestone before work starts. The money is held in escrow, so the freelancer knows it exists and the client knows it will not move until the delivery is approved." },
  { q: "What does Trine charge?", a: "Clients pay a 5% platform fee when funding a milestone. Freelancers pay 0% platform commission and receive 100% of the agreed work amount. A separate 5% processing fee applies to withdrawals." },
  { q: "When do I get paid?", a: "Once the client approves your delivery, the milestone is released and the net amount lands in your available balance. You can then request a withdrawal to Vodafone Cash, InstaPay, WE Pay or Fawry." },
  { q: "How long do withdrawals take?", a: "Withdrawal requests are reviewed manually, usually within one business day. If a request is rejected, the amount returns to your available balance." },
  { q: "What are the withdrawal limits and fees?", a: "Withdrawals are available in USD only. The minimum request is ${{min}} and the maximum request is ${{max}} per withdrawal. Amounts above ${{max}} must be split into multiple requests. A single 5% processing fee applies to every payout method. You must have a verified identity before requesting a withdrawal." },
  { q: "What if the work is not delivered or is poor quality?", a: "Raise a dispute on the milestone and choose a reason. The milestone is frozen while we review it, and we resolve in favour of the client or the freelancer based on the evidence." },
  { q: "What is a trust score?", a: "A 0–100 score that rises when you complete milestones and verify your identity, and falls when disputes are resolved against you. Clients see it next to every proposal." },
  { q: "How do I report a fake profile or a scam?", a: "Use the Report button on any profile or job. Reports go to our moderation queue and we act on confirmed abuse." },
];

function HelpPage() {
  const ui = useUi();
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">{ui("Help &amp; Support")}</h1>
      <p className="mt-2 text-muted-foreground">{ui("Everything about getting paid safely on Trine.")}</p>

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <Wallet className="h-5 w-5 text-primary" />
          <div className="mt-2 text-sm font-semibold">{ui("Payments")}</div>
          <p className="mt-1 text-xs text-muted-foreground">{ui("Escrow, milestones, invoices and withdrawals.")}</p>
        </Card>
        <Card className="p-4">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <div className="mt-2 text-sm font-semibold">{ui("Trust &amp; safety")}</div>
          <p className="mt-1 text-xs text-muted-foreground">{ui("Verification, trust scores, reports and disputes.")}</p>
        </Card>
        <Card className="p-4">
          <LifeBuoy className="h-5 w-5 text-primary" />
          <div className="mt-2 text-sm font-semibold">{ui("Account")}</div>
          <p className="mt-1 text-xs text-muted-foreground">{ui("Profile, portfolio, language and notifications.")}</p>
        </Card>
      </div>

      <h2 className="mt-12 font-display text-xl font-semibold">{ui("Frequently asked questions")}</h2>
      <Accordion type="single" collapsible className="mt-3">
        {FAQS.map((f, i) => (
          <AccordionItem key={ui(f.q)} value={`i${i}`}>
            <AccordionTrigger className="text-start text-sm">{ui(f.q)}</AccordionTrigger>
            <AccordionContent className="text-sm text-muted-foreground">{ui(f.a, { min: WITHDRAWAL_MIN_USD, max: WITHDRAWAL_MAX_USD })}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <Card className="mt-10 flex flex-col gap-2 p-6">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-primary" />
          <h2 className="font-display text-lg font-semibold">{ui("Still stuck?")}</h2>
        </div>
        <p className="text-sm text-muted-foreground">
           {ui("Email")} <a href="mailto:support@trine.app" className="font-medium text-primary hover:underline">support@trine.app</a>  {ui("with your job or milestone reference and we will get back to you.")} </p>
        <p className="text-sm text-muted-foreground">
           {ui("See also our")} <Link to="/terms" className="text-primary hover:underline">{ui("Terms of Service")}</Link>  {ui("and")}{" "}
          <Link to="/privacy" className="text-primary hover:underline">{ui("Privacy Policy")}</Link>.
        </p>
      </Card>
    </div>
  );
}
