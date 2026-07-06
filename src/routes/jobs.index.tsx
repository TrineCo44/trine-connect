import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listOpenJobs } from "@/lib/marketplace.functions";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDistanceToNowStrict } from "date-fns";
import { Search, MapPin, Clock } from "lucide-react";

const CATEGORIES = ["all", "Design", "Development", "Writing", "Marketing", "Video", "Data", "Consulting", "Other"];

export const Route = createFileRoute("/jobs/")({
  component: JobsPage,
});

function JobsPage() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const fn = useServerFn(listOpenJobs);
  const { data, isLoading } = useQuery({
    queryKey: ["jobs", q, category],
    queryFn: () => fn({ data: { q, category } }),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("jobs.title")}</h1>
        <p className="mt-2 text-muted-foreground">{t("jobs.subtitle")}</p>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("jobs.search")} className="ps-9" />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="sm:w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>{c === "all" ? t("jobs.allCategories") : c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[...Array(4)].map((_, i) => <Card key={i} className="h-40 animate-pulse bg-muted/50" />)}
        </div>
      ) : !data?.length ? (
        <Card className="p-10 text-center text-muted-foreground">{t("jobs.empty")}</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.map((job) => (
            <Link key={job.id} to="/jobs/$jobId" params={{ jobId: job.id }} className="group">
              <Card className="h-full p-5 transition-all hover:-translate-y-0.5 hover:shadow-elevated">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="line-clamp-2 font-display text-lg font-semibold group-hover:text-primary">{job.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("jobs.postedBy", { name: job.client?.display_name ?? "—" })} · {t("jobs.postedAgo", { when: formatDistanceToNowStrict(new Date(job.created_at)) })}
                    </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0">{job.category}</Badge>
                </div>
                <p className="line-clamp-3 text-sm text-muted-foreground">{job.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-foreground">
                    {job.currency} {job.budget_min}–{job.budget_max}
                    {job.budget_type === "hourly" && " /hr"}
                  </span>
                  {job.deadline && (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3" /> {new Date(job.deadline).toLocaleDateString()}
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    {t("jobs.proposalCount", { count: job.proposal_count })}
                  </span>
                </div>
                {job.skills_required?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {job.skills_required.slice(0, 5).map((s) => (
                      <span key={s} className="rounded-full bg-accent px-2 py-0.5 text-[11px] text-accent-foreground">{s}</span>
                    ))}
                  </div>
                )}
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
