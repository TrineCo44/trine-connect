import { ui as translateUi, useUi } from "@/i18n/ui";
import { appLocale } from "@/i18n/dates";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getFreelancerPublicProfile } from "@/lib/profiles.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StarRating } from "@/components/reviews/star-rating";
import { ReportButton } from "@/components/reports/report-button";
import { HireButtons } from "@/components/work/hire-buttons";
import { FreelancerGigs } from "@/components/gigs/freelancer-gigs";
import { getFreelancerLevelIndex } from "@/lib/freelancer-levels";
import { useTranslation } from "@/i18n/use-translation";
import { useAuth } from "@/hooks/use-auth";

import { BadgeCheck, MapPin, Briefcase, ShieldCheck, ImageOff, MessageSquare, ExternalLink } from "lucide-react";

export const Route = createFileRoute("/freelancers/$id")({
  head: ({ params }) => ({
    meta: [
      { title: "Freelancer profile · Trine" },
      { name: "description", content: "View this freelancer's portfolio, skills, trust score and client reviews on Trine." },
      { property: "og:title", content: "Freelancer profile · Trine" },
      { property: "og:description", content: "Portfolio, skills, trust score and verified client reviews." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
      { name: "profile:id", content: params.id },
    ],
  }),
  component: FreelancerProfilePage,
  errorComponent: () => <div className="mx-auto max-w-3xl p-10 text-muted-foreground">{translateUi("Could not load this profile.")}</div>,
  notFoundComponent: () => <div className="mx-auto max-w-3xl p-10 text-muted-foreground">{translateUi("Freelancer not found.")}</div>,
});

function FreelancerProfilePage() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { id } = Route.useParams();
  const fn = useServerFn(getFreelancerPublicProfile);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["freelancer-public", id],
    queryFn: () => fn({ data: { id } }),
    enabled: !!user,
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Card className="p-6 text-center">
          <p className="text-muted-foreground">{t("profiles.signInRequired")}</p>
          <Button asChild className="mt-4"><Link to="/auth">{t("nav.signIn")}</Link></Button>
        </Card>
      </div>
    );
  }

  if (isLoading) return <div className="mx-auto max-w-5xl p-10 text-muted-foreground">{ui("Loading…")}</div>;
  if (isError) {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-10 text-muted-foreground">
        <p>{ui("Could not load this profile.")}</p>
        <p className="text-xs">{error instanceof Error ? error.message : ui("Please try again.")}</p>
        <Button variant="outline" onClick={() => refetch()}>{ui("Try again")}</Button>
      </div>
    );
  }
  if (!data) return <div className="mx-auto max-w-5xl p-10 text-muted-foreground">{ui("Freelancer not found.")}</div>;

  const { profile, freelancer, portfolio, reviews } = data;
  const rating = Number(profile.rating_avg ?? 0);
  const ratingCount = Number(profile.rating_count ?? 0);
  const levelIndex = getFreelancerLevelIndex({
    completedContracts: Number(freelancer?.completed_contracts ?? 0),
    ratingAverage: rating,
    reviewCount: ratingCount,
    trustScore: Number(profile.trust_score ?? 0),
    idVerified: !!profile.id_verified,
  });
  const newSellerActive = levelIndex === 0 && !!freelancer?.created_at && Date.now() - new Date(freelancer.created_at).getTime() < 30 * 24 * 60 * 60 * 1000;
  const levelKeys = ["newSeller", "level1", "level2", "topRated", "trinePro"] as const;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="relative h-32 bg-gradient-to-r from-primary/25 via-primary/10 to-transparent bg-cover bg-center" style={profile.cover_url ? { backgroundImage: `linear-gradient(90deg, rgba(20,35,29,.48), rgba(20,35,29,.08)), url("${profile.cover_url}")` } : undefined} />
        <div className="-mt-10 flex flex-col gap-4 p-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-4">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} alt={`${profile.display_name} profile photo`} className="h-20 w-20 rounded-full border-4 border-card object-cover" />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-card bg-primary/15 text-2xl font-bold text-primary">
                {profile.display_name?.[0] ?? "?"}
              </div>
            )}
            <div className="pb-1">
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
                {profile.display_name}
                {profile.id_verified && <BadgeCheck className="h-5 w-5 text-primary" aria-label={ui("ID verified")} />}
                {(levelIndex > 0 || newSellerActive) && <Badge variant={levelIndex >= 3 ? "default" : "secondary"}>{t(`freelancerLevels.${levelKeys[levelIndex]}`)}</Badge>}
              </h1>
              <p className="text-sm text-muted-foreground">{profile.headline || ui("Freelancer on Trine")}</p>
              {freelancer?.availability_status && (
                <Badge variant="secondary" className="mt-2">
                  {freelancer.availability_status === "available" ? ui("Available for work")
                    : freelancer.availability_status === "busy" ? ui("Busy with projects")
                      : ui("Not available")}
                </Badge>
              )}
              {profile.country && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" /> {profile.country}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {profile.id_verified && (
              <Badge variant="secondary" className="gap-1"><ShieldCheck className="h-3.5 w-3.5" />  {ui("ID verified")}</Badge>
            )}
            <Button asChild variant="outline" size="sm" className="gap-2">
              <Link to="/messages"><MessageSquare className="h-4 w-4" />  {ui("Contact")}</Link>
            </Button>
            <HireButtons freelancerId={profile.id} name={profile.display_name} />
            <ReportButton userId={profile.id} />

          </div>
        </div>

        <div className="grid grid-cols-2 gap-px border-t border-border/60 bg-border/60 sm:grid-cols-4">
          <Stat label={ui("Rating")}>
            {ratingCount > 0 ? <>
              <span className="flex items-center gap-2">
                <StarRating value={rating} />
                <span className="text-sm font-semibold">{rating.toFixed(1)}</span>
              </span>
              <span className="text-xs text-muted-foreground">{ratingCount}  {ui("reviews")}</span>
            </> : <span className="text-sm font-medium text-muted-foreground">{ui("No reviews yet.")}</span>}
          </Stat>
          <Stat label={ui("Trust score")}>
            <span className="text-lg font-bold text-primary">{profile.trust_score}</span>
            <span className="text-xs text-muted-foreground">{ui("out of 100")}</span>
          </Stat>
          <Stat label="Jobs completed">
            <span className="inline-flex items-center gap-1 text-lg font-bold">
              <Briefcase className="h-4 w-4 text-primary" /> {freelancer?.completed_contracts ?? 0}
            </span>
          </Stat>
          <Stat label={ui("Hourly rate")}>
            <span className="text-lg font-bold">
              {freelancer?.hourly_rate ? `${freelancer.hourly_rate_currency} ${freelancer.hourly_rate}` : "—"}
            </span>
          </Stat>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">{ui("About")}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {freelancer?.bio || ui("This freelancer hasn't added a bio yet.")}
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">{ui("Portfolio")}</h2>
            {portfolio.length ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {portfolio.map((p: any) => (
                  <div key={p.id} className="overflow-hidden rounded-lg border border-border/60 bg-muted/20">
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.title} loading="lazy" className="h-40 w-full object-cover" />
                    ) : (
                      <div className="flex h-40 w-full items-center justify-center bg-muted/40 text-muted-foreground">
                        <ImageOff className="h-6 w-6" />
                      </div>
                    )}
                    <div className="p-3">
                      <div className="text-sm font-semibold">{p.title}</div>
                      {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">{ui("No work samples added yet.")}</p>
            )}
          </Card>

          <FreelancerGigs freelancerId={profile.id} />

          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">{ui("Reviews")}</h2>
            {reviews.length ? (
              <ul className="mt-4 space-y-4">
                {reviews.map((r: any) => (
                  <li key={r.id} className="border-t border-border/60 pt-4 first:border-t-0 first:pt-0">
                    <div className="flex items-start gap-3">
                      {r.reviewer?.avatar_url ? (
                        <img src={r.reviewer.avatar_url} alt={r.reviewer.display_name} className="h-9 w-9 rounded-full object-cover" />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
                          {r.reviewer?.display_name?.[0] ?? "?"}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{r.reviewer?.display_name ?? ui("Client")}</span>
                          <StarRating value={r.rating} />
                          <span className="text-xs text-muted-foreground">
                            {new Date(r.created_at).toLocaleDateString(appLocale())}
                          </span>
                        </div>
                        {r.job_title && <div className="text-xs text-primary">{r.job_title}</div>}
                        {r.comment && <p className="mt-1 text-sm text-muted-foreground">{r.comment}</p>}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">{ui("No reviews yet.")}</p>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <Card className="p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">{ui("Skills")}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(freelancer?.skills ?? []).length
                ? freelancer!.skills.map((s: string) => <Badge key={s} variant="secondary">{s}</Badge>)
                : <span className="text-sm text-muted-foreground">—</span>}
            </div>
          </Card>
          <Card className="p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">{ui("Details")}</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label="Experience" value={freelancer?.years_experience ? `${freelancer.years_experience} years` : "—"} />
              <Row label={ui("Languages")} value={(freelancer?.languages ?? []).join(", ") || "—"} />
              <Row label={ui("Member since")} value={new Date(profile.created_at).toLocaleDateString(appLocale())} />
            </dl>
          </Card>
          {(freelancer?.portfolio_urls ?? []).filter((url: string) => url.startsWith("https://") || url.startsWith("http://")).length > 0 && (
            <Card className="p-6">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">{ui("Elsewhere online")}</h2>
              <ul className="mt-3 space-y-2">
                {(freelancer?.portfolio_urls ?? []).filter((url: string) => url.startsWith("https://") || url.startsWith("http://")).map((url: string) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 break-all text-sm text-primary underline-offset-4 hover:underline">
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" /> {url}
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Button asChild variant="outline" className="w-full">
            <Link to="/freelancers">{ui("Back to freelancers")}</Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  const ui = useUi();
  return (
    <div className="bg-card p-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 flex flex-col gap-0.5">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const ui = useUi();
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
