// @ts-nocheck JSX types are provided by the application's build environment.
// @ts-ignore The route package is provided by the application's dependency setup.
import { createFileRoute } from "@tanstack/react-router";
const howItWorksVideo = "/hero-video.mp4";

export const Route = createFileRoute("/how-it-works")({
  component: HowItWorks,
});

function HowItWorks() {
  const translations: Record<string, string> = {
    "landing.howItWorks": "How it works",
    "landing.step1Title": "Create your account",
    "landing.step1Desc": "Sign up and set up your profile.",
    "landing.step2Title": "Connect with others",
    "landing.step2Desc": "Find people and opportunities that match your goals.",
    "landing.step3Title": "Build relationships",
    "landing.step3Desc": "Communicate and collaborate with your connections.",
    "landing.step4Title": "Grow together",
    "landing.step4Desc": "Turn your connections into lasting results.",
  };
  const t = (key: string) => translations[key] ?? key;
  const steps = [
    { title: t("landing.step1Title"), desc: t("landing.step1Desc") },
    { title: t("landing.step2Title"), desc: t("landing.step2Desc") },
    { title: t("landing.step3Title"), desc: t("landing.step3Desc") },
    { title: t("landing.step4Title"), desc: t("landing.step4Desc") },
  ];

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="font-display text-4xl font-bold">{t("landing.howItWorks")}</h1>
      
      {/* Video Player */}
      <div className="my-8 overflow-hidden rounded-xl shadow-lg">
        <video
          src={howItWorksVideo}
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-auto object-cover"
        />
      </div>

      <div className="mt-10 space-y-8">
        {steps.map((s, i) => (
          <div key={s.title} className="flex gap-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold">
              {i + 1}
            </div>
            <div>
              <h3 className="font-bold text-lg">{s.title}</h3>
              <p className="text-muted-foreground">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}