import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "@/i18n/use-translation";
import { useState } from "react";
import { ArrowUpRight, CircleHelp, ShieldCheck } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WITHDRAWAL_MIN_USD, WITHDRAWAL_MAX_USD } from "@/lib/finance.constants";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Trine Works — Safe Freelance Payments" },
      { name: "description", content: "Learn how Trine protects freelance work with funded milestones, identity verification, transparent fees and fair dispute support." },
      { property: "og:title", content: "How Trine Works — Safe Freelance Payments" },
      { property: "og:description", content: "A clear guide to projects, funded milestones, withdrawals, verification and dispute support on Trine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HowItWorks,
});

const FAQ_IDS = [
  { id: "account", questions: ["register", "verificationRequired", "languages"] },
  { id: "verification", questions: ["verifyHow", "verifyBenefits", "verifyRejected"] },
  { id: "payments", questions: ["singleMilestone", "withdrawalLimits", "walletCap", "clearance", "servicePackages", "designContests"] },
  { id: "safety", questions: ["reviews", "dispute", "deleteDuringDispute", "privateMessages"] },
  { id: "support", questions: ["supportTime", "crossBorder"] },
] as const;

type FaqCategory = "all" | (typeof FAQ_IDS)[number]["id"];

function HowItWorks() {
  const { t } = useTranslation();
  const [category, setCategory] = useState<FaqCategory>("all");
  const steps = [
    { title: t("landing.step1Title"), desc: t("landing.step1Desc") },
    { title: t("landing.step2Title"), desc: t("landing.step2Desc") },
    { title: t("landing.step3Title"), desc: t("landing.step3Desc") },
    { title: t("landing.step4Title"), desc: t("landing.step4Desc") },
  ];
  const categories: FaqCategory[] = ["all", ...FAQ_IDS.map((item) => item.id)];
  const visibleFaqs = FAQ_IDS.filter((group) => category === "all" || group.id === category).flatMap(
    (group) => group.questions.map((question) => ({ category: group.id, question })),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="mb-10 max-w-2xl">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">{t("howPage.eyebrow")}</p>
        <h1 className="font-display text-4xl font-bold sm:text-5xl">{t("landing.howItWorksTitle")}</h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">{t("howPage.intro")}</p>
      </div>
      
      {/* Process Step Cards - TOP SECTION */}
      <div className="mb-12 grid grid-cols-1 gap-4 md:grid-cols-4">
        {steps.map((s, i) => (
          <div key={s.title} className="rounded-lg border bg-card p-6 shadow-soft">
            <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
              0{i + 1}
            </div>
            <h3 className="font-bold text-lg mb-2">{s.title}</h3>
            <p className="text-sm leading-6 text-muted-foreground">{s.desc}</p>
          </div>
        ))}
      </div>

      {/* Video Section - BOTTOM SECTION */}
      <div className="overflow-hidden rounded-lg border bg-card shadow-elevated">
        <video
          src="/hero-video.mp4"
          autoPlay
          loop
          muted
          playsInline
          controls
          preload="auto"
          className="w-full h-auto object-cover"
        />
      </div>

      <section className="mt-20 border-t border-border pt-12 sm:mt-24 sm:pt-16" aria-labelledby="faq-heading">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
              <CircleHelp aria-hidden="true" className="h-5 w-5" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">{t("howPage.faqEyebrow")}</p>
            <h2 id="faq-heading" className="mt-3 max-w-sm font-display text-3xl font-bold leading-tight sm:text-4xl">
              {t("howPage.faqTitle")}
            </h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">{t("howPage.faqIntro")}</p>

            <div className="mt-8 flex flex-wrap gap-2" aria-label={t("howPage.filterLabel")}>
              {categories.map((item) => (
                <Button
                  key={item}
                  type="button"
                  size="sm"
                  variant={category === item ? "default" : "outline"}
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                  className="rounded-full"
                >
                  {t(`howPage.categories.${item}`)}
                </Button>
              ))}
            </div>

            <div className="mt-8 hidden border-s border-primary/40 ps-4 text-xs leading-5 text-muted-foreground lg:block">
              {t("howPage.trustNote")}
            </div>
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between border-b border-border pb-4 text-xs uppercase tracking-widest text-muted-foreground">
              <span>{t("howPage.ledgerLabel")}</span>
              <span>{t("howPage.answerCount", { count: visibleFaqs.length })}</span>
            </div>
            <Accordion key={category} type="single" collapsible className="border-t border-border">
              {visibleFaqs.map((faq, index) => (
                <AccordionItem key={`${faq.category}-${faq.question}`} value={`${faq.category}-${faq.question}`} className="group border-border">
                  <AccordionTrigger className="gap-4 py-6 text-start hover:no-underline sm:py-7">
                    <span className="flex min-w-0 items-start gap-4 sm:gap-6">
                      <span className="mt-0.5 font-mono text-[11px] font-medium text-primary">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="font-display text-base font-semibold leading-6 text-foreground sm:text-lg">
                        {t(`howPage.questions.${faq.question}.q`)}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pb-7 ps-9 pe-10 text-sm leading-7 text-muted-foreground sm:ps-12 sm:pe-14">
                    <div className={cn("border-s-2 border-primary/40 ps-4", "max-w-2xl")}>{t(`howPage.questions.${faq.question}.a`, faq.question === "withdrawalLimits" ? { min: WITHDRAWAL_MIN_USD, max: WITHDRAWAL_MAX_USD } : undefined)}</div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>

            <div className="mt-8 flex flex-col items-start justify-between gap-5 rounded-lg border bg-card p-6 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <h3 className="font-display font-semibold">{t("howPage.moreTitle")}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t("howPage.moreText")}</p>
                </div>
              </div>
              <Button asChild variant="outline" className="shrink-0">
                <Link to="/help">
                  {t("howPage.visitHelp")}
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}