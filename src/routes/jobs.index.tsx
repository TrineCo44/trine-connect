import { appLocale } from "@/i18n/dates";
import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { listOpenJobs, saveJobAlert } from "@/lib/marketplace.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { JOB_CATEGORIES, JOB_SORTS, type JobSort } from "@/lib/categories";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDistanceToNowStrict } from "@/i18n/dates";
import { Search, Clock } from "lucide-react";
import { BookmarkButton } from "@/components/bookmarks/bookmark-button";

export const Route = createFileRoute("/jobs/")({
  head: () => ({
    meta: [
      { title: "Browse Jobs — Trine" },
      { name: "description", content: "Find open freelance projects on Trine. Filter by category, budget range, and sort by newest or budget." },
      { property: "og:title", content: "Browse Jobs — Trine" },
      { property: "og:description", content: "Find open freelance projects on Trine. Filter by category, budget range, and sort by newest or budget." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JobsPage,
});

function JobsPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [budgetError, setBudgetError] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<JobSort>("newest");
  const [minInput, setMinInput] = useState("");
  const [maxInput, setMaxInput] = useState("");
  const [budget, setBudget] = useState<{ min: number | null; max: number | null }>({ min: null, max: null });
  const fn = useServerFn(listOpenJobs);
  const saveAlertFn = useServerFn(saveJobAlert);
  const saveAlert = useMutation({
    mutationFn: () => saveAlertFn({ data: { query: debouncedQ, category } }),
    onSuccess: () => toast.success(ui("Job alert saved. We will notify you when a matching job is posted.")),
    onError: (error: Error) => toast.error(error.message),
  });
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["jobs", debouncedQ, category, sort, budget.min, budget.max],
    queryFn: () => fn({ data: { q: debouncedQ, category, sort, budget_min: budget.min, budget_max: budget.max } }),
  });

  const applyBudget = () => {
    const min = minInput === "" ? null : Number(minInput);
    const max = maxInput === "" ? null : Number(maxInput);
    if ((min !== null && (!Number.isFinite(min) || min < 0)) || (max !== null && (!Number.isFinite(max) || max < 0))) {
      setBudgetError(ui("Budgets must be zero or greater."));
      return;
    }
    if (min !== null && max !== null && min > max) {
      setBudgetError(ui("Minimum budget cannot exceed maximum budget."));
      return;
    }
    setBudgetError("");
    setBudget({ min, max });
  };
  const clearFilters = () => {
    setQ("");
    setDebouncedQ("");
    setCategory("all");
    setSort("newest");
    setMinInput("");
    setMaxInput("");
    setBudget({ min: null, max: null });
    setBudgetError("");
  };
  const hasActiveFilters = !!q.trim() || category !== "all" || sort !== "newest" || budget.min !== null || budget.max !== null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("jobs.title")}</h1>
        <p className="mt-2 text-muted-foreground">{t("jobs.subtitle")}</p>
      </div>

      <Card className="mb-6 space-y-4 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label={t("jobs.search")} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("jobs.search")} className="ps-9" />
          </div>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="sm:w-64"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("jobs.allCategories")}</SelectItem>
              {JOB_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{ui(c)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as JobSort)}>
            <SelectTrigger className="sm:w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              {JOB_SORTS.map((s) => <SelectItem key={s.value} value={s.value}>{ui(s.label)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="bmin" className="text-xs text-muted-foreground">{ui("Min budget")}</Label>
            <Input id="bmin" type="number" min={0} value={minInput} onChange={(e) => setMinInput(e.target.value)} placeholder="0" className="mt-1 w-28" />
          </div>
          <div>
            <Label htmlFor="bmax" className="text-xs text-muted-foreground">{ui("Max budget")}</Label>
            <Input id="bmax" type="number" min={0} value={maxInput} onChange={(e) => setMaxInput(e.target.value)} placeholder={ui("Any")} className="mt-1 w-28" />
          </div>
          <Button variant="secondary" onClick={applyBudget}>{ui("Apply")}</Button>
          <Button variant="ghost" onClick={clearFilters} disabled={!hasActiveFilters && !minInput && !maxInput}>{ui("Clear")}</Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <p className="text-xs text-muted-foreground">{ui("Get notified when new jobs match your keyword or category.")}</p>
          {user && (
            <div className="flex items-center gap-2">
              <Button asChild type="button" size="sm" variant="ghost">
                <Link to="/job-alerts">{ui("Manage alerts")}</Link>
              </Button>
              {(debouncedQ || category !== "all") && (
                <Button type="button" size="sm" variant="outline" onClick={() => saveAlert.mutate()} disabled={saveAlert.isPending}>
                  {saveAlert.isPending ? ui("Saving…") : ui("Save job alert")}
                </Button>
              )}
            </div>
          )}
        </div>
        {budgetError && <p role="alert" className="text-sm font-medium text-destructive">{budgetError}</p>}
      </Card>

      <div className="mb-4 flex items-center justify-between gap-3 text-sm text-muted-foreground" aria-live="polite">
        <span>{isLoading || isFetching ? ui("Searching jobs…") : ui("{{count}} jobs found", { count: data?.length ?? 0 })}</span>
        {hasActiveFilters && <button type="button" onClick={clearFilters} className="font-medium text-primary underline-offset-4 hover:underline">{ui("Clear all filters")}</button>}
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[...Array(4)].map((_, i) => <Card key={i} className="h-40 animate-pulse bg-muted/50" />)}
        </div>
      ) : !data?.length ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center text-muted-foreground">
          <p>{t("jobs.empty")}</p>
          {hasActiveFilters && <Button variant="outline" onClick={clearFilters}>{ui("Clear all filters")}</Button>}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.map((job) => (
            <Link key={job.id} to="/jobs/$jobId" params={{ jobId: job.id }} className="group">
              <Card className="h-full p-5 transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-elevated motion-reduce:transform-none">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="line-clamp-2 font-display text-lg font-semibold group-hover:text-primary">{job.title}</h3>
                    <BookmarkButton jobId={job.id} />
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("jobs.postedBy", { name: job.client?.display_name ?? "—" })} · {t("jobs.postedAgo", { when: formatDistanceToNowStrict(new Date(job.created_at)) })}
                    </p>
                    {job.company_name && (
                      <p className="mt-1 text-xs font-medium text-primary">
                        {job.company_name}{job.company_size ? ` · ${job.company_size}` : ""}
                      </p>
                    )}
                  </div>
                  <Badge variant="secondary" className="shrink-0">{ui(job.category)}</Badge>
                </div>
                <p className="line-clamp-3 text-sm text-muted-foreground">{job.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-foreground">
                    {job.currency} {job.budget_min}–{job.budget_max}
                    {job.budget_type === "hourly" && " /hr"}
                  </span>
                  {job.deadline && (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3" /> {new Date(job.deadline).toLocaleDateString(appLocale())}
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
