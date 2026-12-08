import { useUi } from "@/i18n/ui";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "@/i18n/use-translation";
import { motion } from "framer-motion";
import { ArrowRight, ShieldCheck, Coins, Globe2, Languages as LanguagesIcon, BadgeCheck, Gavel, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useEffect } from "react";
import { JOB_CATEGORIES } from "@/lib/categories";
export const Route = createFileRoute("/")({
  head: () => ({ meta: [{"title": "Trine — Freelance marketplace"}, {"name": "description", "content": "Find freelance talent and projects with milestone-based payments on Trine."}, {"property": "og:title", "content": "Trine — Freelance marketplace"}, {"property": "og:description", "content": "Find freelance talent and projects with milestone-based payments on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: LandingPage,
});

function LandingPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && user) navigate({ to: "/dashboard", replace: true });
  }, [user, loading, navigate]);
  // Keep the landing page rendered while the signed-in redirect runs.
  // This avoids a blank screen if navigation is delayed or interrupted.

  const features = [
    { icon: ShieldCheck, title: t("landing.featureEscrowTitle"), desc: t("landing.featureEscrowDesc") },
    { icon: Coins, title: t("landing.featureCommissionTitle"), desc: t("landing.featureCommissionDesc") },
    { icon: Globe2, title: t("landing.featureMultiCurrencyTitle"), desc: t("landing.featureMultiCurrencyDesc") },
    { icon: LanguagesIcon, title: t("landing.featureRtlTitle"), desc: t("landing.featureRtlDesc") },
    { icon: BadgeCheck, title: t("landing.featureVerifiedTitle"), desc: t("landing.featureVerifiedDesc") },
    { icon: Gavel, title: t("landing.featureDisputeTitle"), desc: t("landing.featureDisputeDesc") },
  ];

  const steps = [
    { title: t("landing.step1Title"), desc: t("landing.step1Desc") },
    { title: t("landing.step2Title"), desc: t("landing.step2Desc") },
    { title: t("landing.step3Title"), desc: t("landing.step3Desc") },
    { title: t("landing.step4Title"), desc: t("landing.step4Desc") },
  ];

  return (
    <div className="min-h-screen bg-background">
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10 gradient-warm" />
        <div className="absolute -top-40 right-1/4 -z-10 h-[500px] w-[500px] rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-40 left-1/4 -z-10 h-[400px] w-[400px] rounded-full bg-coral/15 blur-3xl" />

        <div className="mx-auto grid max-w-7xl gap-14 px-6 py-20 md:grid-cols-2 md:py-28 lg:py-32">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex flex-col justify-center"
          >
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/15 bg-card/80 px-4 py-2 text-xs font-semibold tracking-wide text-primary shadow-soft backdrop-blur">
              <Sparkles className="h-3 w-3" /> {t("landing.eyebrow")}
            </span>
            <h1 className="mt-6 max-w-2xl font-display text-4xl font-bold leading-[1.04] tracking-tight text-primary text-balance sm:text-5xl lg:text-6xl">
              {t("landing.heroTitle")}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground text-balance sm:text-lg">
              {t("landing.heroSubtitle")}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button size="lg" asChild className="shadow-coral">
                <Link to="/jobs/new"><span>{t("landing.ctaClient")}</span> <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" /></Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/jobs">{t("landing.ctaFreelancer")}</Link>
              </Button>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">{t("landing.trustBar")}</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="relative"
          >
            <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elevated">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">{ui("Milestone 2 of 3")}</div>
                  <div className="font-display text-lg font-semibold">{ui("Landing page (AR + EN)")}</div>
                </div>
                <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-medium text-success">{ui("Funded")}</span>
              </div>
              <div className="space-y-3">
                {[
                  { label: ui("Discovery + wireframes"), amount: "$300", status: "Released", tone: "text-success" },
                  { label: ui("Design & build"), amount: "$650", status: "In escrow", tone: "text-primary" },
                  { label: ui("Launch + handoff"), amount: "$250", status: "Pending", tone: "text-muted-foreground" },
                ].map((m) => (
                  <div key={ui(m.label)} className="flex items-center justify-between rounded-2xl border border-border/50 bg-background/75 px-4 py-3.5 transition-colors hover:bg-accent/50">
                    <div>
                      <div className="text-sm font-medium">{ui(m.label)}</div>
                      <div className="text-xs text-muted-foreground">{m.amount}</div>
                    </div>
                    <span className={`text-xs font-semibold ${m.tone}`}>{ui(m.status)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-2xl border border-primary/15 bg-primary/5 p-4 text-xs leading-relaxed text-primary">
                <span className="font-semibold">$650</span>  {ui("held in escrow. Released to freelancer on approval.")} </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-24 sm:py-28">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{t("landing.featuresTitle")}</h2>
        </div>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              className="group rounded-3xl border border-border/60 bg-card/90 p-7 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/20 hover:shadow-elevated"
            >
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="border-y border-border/60 bg-sand/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{t("landing.howItWorksTitle")}</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <div key={s.title} className="relative rounded-3xl border border-border/60 bg-card p-7 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-elevated">
                <div className="absolute -top-3 start-6 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground shadow-soft">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-primary/10 bg-[#F0F5F1] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {JOB_CATEGORIES.map((category, i) => (
              <motion.div
                key={category}
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.25, delay: (i % 4) * 0.03 }}
              >
                <Link
                  to="/jobs"
                  className="flex min-h-[76px] items-center rounded-xl border border-[#C8DCCF] bg-[#DDEBE1] px-5 py-5 font-display text-sm font-semibold text-[#244B36] shadow-soft transition-colors hover:bg-[#CFE1D5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:text-base"
                >
                  {ui(category)}
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="relative overflow-hidden rounded-[2rem] border border-primary/20 gradient-hero p-10 text-primary-foreground shadow-elevated sm:p-16 lg:p-20">
          <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_20%_20%,white_1px,transparent_1px)] [background-size:24px_24px]" />
          <div className="relative">
            <h2 className="font-display text-3xl font-bold sm:text-4xl">{t("landing.finalCta")}</h2>
            <p className="mt-3 max-w-xl text-primary-foreground/85">{t("landing.finalCtaDesc")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="secondary" asChild>
                <Link to="/jobs/new">{t("landing.readyClient")}</Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground hover:text-primary">
                <Link to="/auth">{t("landing.readyFreelancer")}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
