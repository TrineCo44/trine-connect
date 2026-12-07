import type { ReactNode } from "react";
import { useUi } from "@/i18n/ui";
import { appLocale } from "@/i18n/dates";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "@/i18n/use-translation";
import { useAuth } from "@/hooks/use-auth";
import { getClientPublicProfile } from "@/lib/profiles.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BadgeCheck, MapPin, ShieldCheck, CalendarDays, Building2, Users, Globe } from "lucide-react";
import { StarRating } from "@/components/reviews/star-rating";

export const Route = createFileRoute("/clients/$id")({
  head: () => ({ meta: [
    { title: "Client profile · Trine" },
    { name: "description", content: "View a client's public profile, hiring history and jobs on Trine." },
    { property: "og:title", content: "Client profile · Trine" },
    { property: "og:description", content: "View a client's public profile, hiring history and jobs on Trine." },
    { property: "og:type", content: "profile" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ClientProfilePage,
});

function ClientProfilePage() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { id } = Route.useParams();
  const fn = useServerFn(getClientPublicProfile);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["client-public", id],
    queryFn: () => fn({ data: { id } }),
    enabled: !!user,
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <Card className="p-6 text-center">
          <p className="text-muted-foreground">{t("profiles.signInRequired")}</p>
          <Button asChild className="mt-4"><Link to="/auth">{t("nav.signIn")}</Link></Button>
        </Card>
      </div>
    );
  }

  if (isLoading) return <div className="mx-auto max-w-4xl p-10 text-muted-foreground">{ui("Loading…")}</div>;
  if (isError || !data) return <div className="mx-auto max-w-4xl p-10 text-muted-foreground">{ui("Client not found.")}</div>;

  const { profile, jobs, stats } = data;
  const initials = (profile.display_name || "?").slice(0, 2).toUpperCase();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Card className="overflow-hidden">
        <div className="relative h-32 bg-gradient-to-r from-primary/25 via-accent to-transparent bg-cover bg-center" style={profile.cover_url ? { backgroundImage: `linear-gradient(90deg, rgba(20,35,29,.48), rgba(20,35,29,.08)), url("${profile.cover_url}")` } : undefined} />
        <div className="-mt-11 flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
          <div className="flex items-end gap-4">
            {profile.avatar_url ? <img src={profile.avatar_url} alt={profile.display_name} className="h-20 w-20 rounded-full border-4 border-card object-cover" /> : <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-card bg-primary/15 text-2xl font-bold text-primary">{initials}</div>}
            <div className="pb-1">
              <h1 className="flex flex-wrap items-center gap-2 font-display text-2xl font-bold">{profile.display_name}{profile.id_verified && <BadgeCheck className="h-5 w-5 text-primary" aria-label={ui("ID verified")} />}</h1>
              <p className="text-sm text-muted-foreground">{profile.headline || ui("Client on Trine")}</p>
              {profile.country && <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{profile.country}</p>}
            </div>
          </div>
          {profile.id_verified && <Badge variant="secondary" className="w-fit gap-1"><ShieldCheck className="h-3.5 w-3.5" />{ui("ID verified")}</Badge>}
        </div>
        <div className="grid grid-cols-2 gap-px border-t border-border/60 bg-border/60 sm:grid-cols-4">
          <div className="bg-card p-4"><div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{ui("Rating")}</div>{stats.ratingCount ? <><div className="mt-1 flex items-center gap-2"><span className="text-xl font-bold text-primary">{stats.ratingAverage.toFixed(1)}</span><StarRating value={stats.ratingAverage} /></div><div className="text-xs text-muted-foreground">{ui("{{count}} reviews", { count: stats.ratingCount })}</div></> : <div className="mt-1 text-sm text-muted-foreground">{ui("No reviews yet.")}</div>}</div>
          <Stat label={ui("Trust score")} value={String(profile.trust_score ?? 0)} detail={ui("out of 100")} />
          <Stat label={ui("Jobs posted")} value={String(stats.jobsPosted)} />
          <Stat label={ui("Completed projects")} value={String(stats.completed)} />
        </div>
      </Card>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="space-y-6">
          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">{ui("Reviews")}</h2>
            {data.reviews.length ? <ul className="mt-4 space-y-4">{data.reviews.map((review: any) => (
              <li key={review.id} className="border-t border-border/60 pt-4 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{review.reviewer?.display_name ?? ui("User")}</span>
                  <StarRating value={review.rating} />
                  <span className="text-xs text-muted-foreground">{new Date(review.created_at).toLocaleDateString(appLocale())}</span>
                </div>
                {review.job_title && <div className="mt-1 text-xs text-primary">{review.job_title}</div>}
                {review.comment && <p className="mt-2 text-sm text-muted-foreground">{review.comment}</p>}
              </li>
            ))}</ul> : <p className="mt-2 text-sm text-muted-foreground">{ui("No reviews yet.")}</p>}
          </Card>
          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">{ui("Hiring activity")}</h2>
            {jobs.length ? <div className="mt-4 divide-y divide-border">{jobs.map((job: any) => (
              <Link key={job.id} to="/jobs/$jobId" params={{ jobId: job.id }} className="block py-4 first:pt-0 last:pb-0 hover:bg-muted/30">
                <div className="flex flex-wrap items-start justify-between gap-2"><div className="font-semibold text-foreground">{job.title}</div><Badge variant={job.status === "open" ? "default" : "secondary"}>{ui(job.status.replace("_", " "))}</Badge></div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span>{ui(job.category)}</span><span>{job.currency} {job.budget_min ?? "—"}–{job.budget_max ?? "—"}{job.budget_type === "hourly" ? " /hr" : ""}</span><span>{new Date(job.created_at).toLocaleDateString(appLocale())}</span></div>
              </Link>
            ))}</div> : <p className="mt-2 text-sm text-muted-foreground">{ui("No public jobs posted yet.")}</p>}
          </Card>
        </section>
        <aside className="space-y-5">
          <Card className="p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">{ui("Client details")}</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <Detail icon={<CalendarDays className="h-4 w-4" />} label={ui("Member since")} value={new Date(profile.created_at).toLocaleDateString(appLocale())} />
              <Detail icon={<ShieldCheck className="h-4 w-4" />} label={ui("Verification")} value={profile.id_verified ? ui("ID verified") : ui("Not verified")} />
            </dl>
          </Card>
          {(profile.company_name || profile.company_size || profile.company_website || profile.company_description) && (
            <Card className="min-w-0 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-primary">{ui("Company details")}</h2>
              <dl className="mt-3 space-y-3 text-sm">
                {profile.company_name && <Detail icon={<Building2 className="h-4 w-4" />} label={ui("Company name")} value={profile.company_name} />}
                {profile.company_size && <Detail icon={<Users className="h-4 w-4" />} label={ui("Company size")} value={profile.company_size} />}
                {profile.company_website && <div className="flex items-center gap-2"><Globe className="h-4 w-4 shrink-0 text-muted-foreground" /><div className="min-w-0"><div className="text-xs text-muted-foreground">{ui("Company website")}</div><a href={profile.company_website} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline-offset-4 hover:underline">{profile.company_website}</a></div></div>}
              </dl>
              {profile.company_description && <p className="mt-4 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{profile.company_description}</p>}
            </Card>
          )}
          <Button asChild variant="outline" className="w-full"><Link to="/jobs">{ui("Browse jobs")}</Link></Button>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="bg-card p-4"><div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div><div className="mt-1 text-xl font-bold text-primary">{value}</div>{detail && <div className="text-xs text-muted-foreground">{detail}</div>}</div>;
}

function Detail({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="flex items-center gap-2"><span className="text-muted-foreground">{icon}</span><div className="min-w-0 flex-1"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div></div>;
}
