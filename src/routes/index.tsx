import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { ArrowRight, ShieldCheck, Coins, Globe2, Languages as LanguagesIcon, BadgeCheck, Gavel, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useEffect } from "react";
import howItWorksVideo from "../assets/how-it-works.mp4";
export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && user) navigate({ to: "/dashboard", replace: true });
  }, [user, loading, navigate]);
  if (loading || user) return null;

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
    {/* How It Works Section */}
<section className="py-16 px-4 max-w-5xl mx-auto text-center">
  <div className="mb-8">
    <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
      How Trine Works
    </h2>
    <p className="mt-2 text-lg text-muted-foreground">
      Watch how easy it is to find high-value projects and grow your freelance career.
    </p>
  </div>

  {/* Video Player Card */}
  <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
    <video
      controls
      autoPlay
      loop
      muted
      playsInline
      className="w-full h-auto aspect-video object-cover"
    >
      <source src={howItWorksVideo} type="video/mp4" />
      Your browser does not support the video tag.
    </video>
  </div>
</section>
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 gradient-warm" />
        <div className="absolute -top-40 right-1/4 -z-10 h-[500px] w-[500px] rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-40 left-1/4 -z-10 h-[400px] w-[400px] rounded-full bg-coral/15 blur-3xl" />

        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-2 md:py-24 lg:py-32">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex flex-col justify-center"
          >
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="h-3 w-3" /> {t("landing.eyebrow")}
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold leading-[1.05] tracking-tight text-ink text-balance sm:text-5xl lg:text-6xl">
              {t("landing.heroTitle")}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground text-balance">
              {t("landing.heroSubtitle")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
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
                  <div className="text-xs text-muted-foreground">Milestone 2 of 3</div>
                  <div className="font-display text-lg font-semibold">Landing page (AR + EN)</div>
                </div>
                <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-medium text-success">Funded</span>
              </div>
              <div className="space-y-3">
                {[
                  { label: "Discovery + wireframes", amount: "3,000 EGP", status: "Released", tone: "text-success" },
                  { label: "Design & build", amount: "6,500 EGP", status: "In escrow", tone: "text-primary" },
                  { label: "Launch + handoff", amount: "2,500 EGP", status: "Pending", tone: "text-muted-foreground" },
                ].map((m) => (
                  <div key={m.label} className="flex items-center justify-between rounded-xl bg-muted/60 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium">{m.label}</div>
                      <div className="text-xs text-muted-foreground">{m.amount}</div>
                    </div>
                    <span className={`text-xs font-semibold ${m.tone}`}>{m.status}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-xl border border-dashed border-primary/30 bg-primary/5 p-3 text-xs text-primary">
                <span className="font-semibold">6,500 EGP</span> held in escrow. Released to freelancer on approval.
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{t("landing.featuresTitle")}</h2>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              className="group rounded-2xl border border-border/60 bg-card p-6 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-elevated"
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

      {/* HOW IT WORKS */}
      <section className="border-y border-border/60 bg-sand/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{t("landing.howItWorksTitle")}</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <div key={s.title} className="relative rounded-2xl border border-border/60 bg-card p-6">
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

      {/* FINAL CTA */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="relative overflow-hidden rounded-3xl border border-border/60 gradient-hero p-10 text-primary-foreground shadow-elevated sm:p-16">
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
    </>
  );
}
