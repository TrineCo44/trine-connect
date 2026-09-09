import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18n";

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
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="font-display text-4xl font-bold mb-8">{t("landing.howItWorks")}</h1>
      
      {/* 4 Steps Section */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-12">
        {steps.map((s, i) => (
          <div key={s.title} className="rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-bold mb-4">
              0{i + 1}
            </div>
            <h3 className="font-bold text-lg mb-2">{s.title}</h3>
            <p className="text-sm text-muted-foreground">{s.desc}</p>
          </div>
        ))}
      </div>

      {/* Video Player below steps */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-lg">
        <video
          src="/hero-video.mp4"
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-auto object-cover"
        />
      </div>
    </div>
  );
}import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18n";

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
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="font-display text-4xl font-bold mb-8">{t("landing.howItWorks")}</h1>
      
      {/* 4 Steps Section */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-12">
        {steps.map((s, i) => (
          <div key={s.title} className="rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-bold mb-4">
              0{i + 1}
            </div>
            <h3 className="font-bold text-lg mb-2">{s.title}</h3>
            <p className="text-sm text-muted-foreground">{s.desc}</p>
          </div>
        ))}
      </div>

      {/* Video Player below steps */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-lg">
        <video
          src="/hero-video.mp4"
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-auto object-cover"
        />
      </div>
    </div>
  );
}