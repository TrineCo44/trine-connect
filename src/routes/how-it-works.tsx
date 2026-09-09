// @ts-nocheck
// @ts-expect-error The router package is provided by the application runtime.
import { createFileRoute } from "@tanstack/react-router";
const translations: Record<string, string> = {
  "landing.howItWorks": "How it works",
  "landing.step1Title": "Connect",
  "landing.step1Desc": "Connect your account to get started.",
  "landing.step2Title": "Configure",
  "landing.step2Desc": "Configure your preferences and workflow.",
  "landing.step3Title": "Collaborate",
  "landing.step3Desc": "Work together with your team seamlessly.",
  "landing.step4Title": "Grow",
  "landing.step4Desc": "Use your insights to grow your business.",
};

const t = (key: string) => translations[key] ?? key;

export const Route = createFileRoute("/how-it-works")({
  component: HowItWorks,
});

function HowItWorks() {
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