import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { useAuth } from "@/hooks/use-auth";
import { listFreelancers } from "@/lib/marketplace.functions";
import { listActiveGigs } from "@/lib/gigs.functions";
import { GigCatalog, type Gig } from "@/components/gigs/freelancer-gigs";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Search, Star, BadgeCheck } from "lucide-react";

export const Route = createFileRoute("/freelancers/")({
  head: () => ({
    meta: [
      { title: "Hire vetted freelancers · Trine" },
      { name: "description", content: "Browse trusted freelancers on Trine — skills, portfolios, trust scores and client reviews in one place." },
      { property: "og:title", content: "Hire vetted freelancers · Trine" },
      { property: "og:description", content: "Browse trusted freelancers with portfolios, trust scores and client reviews." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FreelancersPage,
});

function FreelancersPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const fn = useServerFn(listFreelancers);
  const { data } = useQuery({ queryKey: ["freelancers", q], queryFn: () => fn({ data: { q } }), enabled: !!user });
  const gigsFn = useServerFn(listActiveGigs);
  const { data: gigs } = useQuery({ queryKey: ["active-gigs"], queryFn: () => gigsFn(), enabled: !!user });

  if (!user) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("freelancers.title")}</h1>
        <Card className="mt-8 p-6 text-center">
          <p className="text-muted-foreground">{t("profiles.signInRequired")}</p>
          <Button asChild className="mt-4"><Link to="/auth">{t("nav.signIn")}</Link></Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("freelancers.title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("freelancers.subtitle")}</p>

      <div className="relative mt-6 max-w-md">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder={t("freelancers.search")} value={q} onChange={(e) => setQ(e.target.value)} className="ps-9" />
      </div>

      <section className="mt-8 space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold">{t("gigs.catalogTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("gigs.catalogSubtitle")}</p>
        </div>
        <GigCatalog gigs={(gigs ?? []) as Gig[]} query={q} />
      </section>

      <h2 className="mt-10 font-display text-2xl font-semibold">{t("freelancers.title")}</h2>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(data ?? []).map((f: any) => (
          <Card key={f.user_id} className="p-5 transition hover:border-primary/40">
            <Link to="/freelancers/$id" params={{ id: f.user_id }} className="block">
            <div className="flex items-start gap-3">
              {f.profile?.avatar_url ? (
                <img src={f.profile.avatar_url} alt={f.profile.display_name} className="h-12 w-12 rounded-full object-cover" />
              ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                {f.profile?.display_name?.[0] ?? "?"}
              </div>
              )}
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                  {f.profile?.display_name}
                  {f.profile?.verification === "verified" && <BadgeCheck className="h-4 w-4 text-primary" />}
                  {(f.freelancer_level > 0 || f.new_seller_active) && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                    {t(["freelancerLevels.newSeller", "freelancerLevels.level1", "freelancerLevels.level2", "freelancerLevels.topRated", "freelancerLevels.trinePro"][f.freelancer_level ?? 0])}
                  </span>}
                </div>
                <div className="text-xs text-muted-foreground">{f.profile?.headline || "—"}</div>
                <div className="mt-1">
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">
                    {f.availability_status === "busy" ? ui("Busy with projects")
                      : f.availability_status === "unavailable" ? ui("Not available")
                        : ui("Available for work")}
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{f.bio || "—"}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(f.skills ?? []).slice(0, 4).map((s: string) => (
                <span key={s} className="rounded-full bg-accent px-2 py-0.5 text-[11px] text-accent-foreground">{s}</span>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between text-xs">
              {Number(f.rating_count ?? 0) > 0 ? (
                <span className="inline-flex items-center gap-1 text-warning">
                  <Star className="h-3.5 w-3.5 fill-current" /> {Number(f.rating_avg ?? 0).toFixed(1)} · {t("freelancers.reviews", { count: f.rating_count })}
                </span>
              ) : (
                <span className="text-muted-foreground">{ui("No reviews yet.")}</span>
              )}
              {f.hourly_rate && (
                <span className="font-semibold">{f.hourly_rate_currency} {f.hourly_rate}{ui("/hr")}</span>
              )}
            </div>
            </Link>
          </Card>
        ))}
        {!data?.length && <Card className="p-10 text-center text-muted-foreground sm:col-span-2 lg:col-span-3">{t("freelancers.empty")}</Card>}
      </div>
    </div>
  );
}
