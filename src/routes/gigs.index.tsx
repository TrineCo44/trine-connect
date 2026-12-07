import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { listActiveGigs } from "@/lib/gigs.functions";
import { getMyProfile } from "@/lib/marketplace.functions";
import { useAuth } from "@/hooks/use-auth";
import { GigCatalog, FreelancerGigs, type Gig } from "@/components/gigs/freelancer-gigs";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";

export const Route = createFileRoute("/gigs/")({
  head: () => ({
    meta: [
      { title: "Services Marketplace — Trine" },
      { name: "description", content: "Browse ready-to-buy fixed-price service packages from freelancers on Trine. Order instantly without posting a job." },
      { property: "og:title", content: "Services Marketplace — Trine" },
      { property: "og:description", content: "Browse ready-to-buy fixed-price service packages from freelancers on Trine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GigsPage,
});

function GigsPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const { user } = useAuth();
  const profileFn = useServerFn(getMyProfile);
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => profileFn(), enabled: !!user });
  const gigsFn = useServerFn(listActiveGigs);
  const { data: gigs, isLoading } = useQuery({
    queryKey: ["active-gigs"],
    queryFn: () => gigsFn(),
    enabled: !!user,
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("gigs.catalogTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("gigs.catalogSubtitle")}</p>
        <Card className="mt-8 p-6 text-center">
          <p className="text-muted-foreground">{t("profiles.signInRequired")}</p>
          <Button asChild className="mt-4"><Link to="/auth">{t("nav.signIn")}</Link></Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("gigs.catalogTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("gigs.catalogSubtitle")}</p>
      </div>

      {user && me?.roles?.includes("freelancer") && me.profile?.id && (
        <div className="mb-8 rounded-2xl border border-primary/15 bg-card p-5 shadow-soft">
          <FreelancerGigs freelancerId={me.profile.id} />
        </div>
      )}

      <div className="relative mb-8 max-w-md">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder={t("gigs.search") || t("freelancers.search")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="ps-9"
        />
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="h-64 animate-pulse bg-muted/50" />
          ))}
        </div>
      ) : (
        <GigCatalog gigs={(gigs ?? []) as Gig[]} query={q} />
      )}
    </div>
  );
}
