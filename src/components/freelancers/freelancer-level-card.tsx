import { useTranslation } from "@/i18n/use-translation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, LockKeyhole, Crown, Sparkles } from "lucide-react";

type Props = {
  completedContracts: number;
  ratingAverage: number;
  reviewCount: number;
  trustScore: number;
  idVerified: boolean;
};

const LEVELS = [
  { key: "newSeller", contracts: 0, rating: 0, reviews: 0, trust: 0, verified: false },
  { key: "level1", contracts: 5, rating: 4.5, reviews: 3, trust: 0, verified: false },
  { key: "level2", contracts: 15, rating: 4.7, reviews: 8, trust: 0, verified: false },
  { key: "topRated", contracts: 30, rating: 4.8, reviews: 15, trust: 90, verified: true },
  { key: "trinePro", contracts: 75, rating: 4.9, reviews: 30, trust: 95, verified: true },
] as const;

export function getFreelancerLevelIndex(stats: Props) {
  let level = 0;
  for (let i = 1; i < LEVELS.length; i++) {
    const target = LEVELS[i];
    if (
      stats.completedContracts >= target.contracts &&
      stats.ratingAverage >= target.rating &&
      stats.reviewCount >= target.reviews &&
      stats.trustScore >= target.trust &&
      (!target.verified || stats.idVerified)
    ) level = i;
  }
  return level;
}

export function FreelancerLevelCard(props: Props) {
  const { t } = useTranslation();
  const current = getFreelancerLevelIndex(props);
  const next = LEVELS[current + 1];
  const currentName = t(`freelancerLevels.${LEVELS[current].key}`);
  const progress = next ? Math.min(100, (props.completedContracts / next.contracts) * 100) : 100;
  const benefits = current >= 3;

  return (
    <Card className="mb-5 space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{t("freelancerLevels.title")}</p>
          <h2 className="mt-1 flex items-center gap-2 text-xl font-bold">
            {current >= 4 ? <Sparkles className="h-5 w-5 text-amber-500" /> : current >= 3 ? <Crown className="h-5 w-5 text-amber-500" /> : null}
            {currentName}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("freelancerLevels.subtitle")}</p>
        </div>
        {benefits ? (
          <Badge className="bg-emerald-600 text-white">{t("freelancerLevels.zeroFee")}</Badge>
        ) : (
          <Badge variant="secondary">{t("freelancerLevels.fiveFee")}</Badge>
        )}
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {LEVELS.map((level, index) => (
          <div key={level.key} className="min-w-0 text-center">
            <div className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full ${index <= current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              {index <= current ? <CheckCircle2 className="h-4 w-4" /> : <LockKeyhole className="h-3.5 w-3.5" />}
            </div>
            <p className={`mt-1 text-[10px] leading-tight sm:text-xs ${index === current ? "font-bold text-foreground" : "text-muted-foreground"}`}>
              {t(`freelancerLevels.${level.key}`)}
            </p>
          </div>
        ))}
      </div>

      {next ? (
        <div className="space-y-2 rounded-lg bg-muted/50 p-3">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-medium">{t("freelancerLevels.nextGoal", { level: t(`freelancerLevels.${next.key}`) })}</span>
            <span className="text-muted-foreground">{props.completedContracts}/{next.contracts}</span>
          </div>
          <Progress value={progress} />
          <p className="text-xs text-muted-foreground">
            {t("freelancerLevels.requirements", {
              contracts: next.contracts,
              rating: next.rating.toFixed(1),
              reviews: next.reviews,
              trust: next.trust || "—",
              verification: next.verified ? t("freelancerLevels.idRequired") : t("freelancerLevels.idOptional"),
            })}
          </p>
        </div>
      ) : (
        <p className="rounded-lg bg-muted/50 p-3 text-sm font-medium text-emerald-700 dark:text-emerald-400">{t("freelancerLevels.maxLevel")}</p>
      )}

      {benefits && (
        <>
          <div className="grid gap-2 rounded-lg border border-emerald-500/30 p-3 text-sm sm:grid-cols-3">
            <span>{t("freelancerLevels.priorityPlacement")}</span>
            <span>{t("freelancerLevels.premiumPositioning")}</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">{t("freelancerLevels.zeroFee")}</span>
          </div>
          <p className="text-xs text-muted-foreground">{t("freelancerLevels.chargeMore")}</p>
          <p className="text-xs text-emerald-700 dark:text-emerald-400">{t("freelancerLevels.noFeeBenefit")}</p>
        </>
      )}
    </Card>
  );
}
