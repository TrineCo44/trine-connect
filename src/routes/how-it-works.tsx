import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import howItWorksVideo from "../assets/how-it-works.mp4";
export const Route = createFileRoute("/how-it-works")({
  component: HowItWorks,
});

function HowItWorks() {
  const { t } = useTranslation();
  const steps = [
    { title: t("landing.step1Title"), desc: t("landing.step1Desc") },
    { title: t("landing.step2Title"), desc: t("landing.step2Desc") },
    { title: t("landing.step3Title"), desc: t("landing.step3Desc") },
    { title: t("landing.step4Title"), desc: t("landing.step4Desc") },
  ];
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="font-display text-4xl font-bold">{t("landing.howItWorksTitle")}</h1>
      <div className="mt-10 space-y-8">
        {steps.map((s, i) => (
          <div key={s.title} className="flex gap-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold">
              {i + 1}
            </div>
            {/* Video Player Section */}
      <div className="mt-12 relative overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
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
            <div>
              <h3 className="font-display text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-muted-foreground">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
