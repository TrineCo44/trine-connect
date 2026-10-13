import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNowStrict } from "@/i18n/dates";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { BookmarkButton } from "@/components/bookmarks/bookmark-button";

export const Route = createFileRoute("/_authenticated/saved-jobs")({
  head: () => ({ meta: [{"title": "Saved jobs — Trine"}, {"name": "description", "content": "Return to your bookmarked freelance projects on Trine."}, {"property": "og:title", "content": "Saved jobs — Trine"}, {"property": "og:description", "content": "Return to your bookmarked freelance projects on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: SavedJobsPage,
});

function SavedJobsPage() {
  const ui = useUi();
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["saved-jobs-list", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("saved_jobs")
        .select("job_id, created_at, jobs(id, title, description, category, currency, budget_min, budget_max, status, created_at)")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows = (data ?? []).filter((r) => r.jobs);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{ui("Saved jobs")}</h1>
      <p className="mt-2 text-muted-foreground">{ui("Jobs you bookmarked while browsing.")}</p>

      <div className="mt-6 space-y-3">
        {isLoading ? (
          [...Array(3)].map((_, i) => <Card key={i} className="h-24 animate-pulse bg-muted/50" />)
        ) : rows.length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">
             {ui("Nothing saved yet. Browse")} <Link to="/jobs" className="text-primary hover:underline">{ui("open jobs")}</Link>  {ui("and tap the bookmark icon.")} </Card>
        ) : (
          rows.map((r) => {
            const job = r.jobs as NonNullable<typeof r.jobs>;
            return (
              <Card key={r.job_id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <Link to="/jobs/$jobId" params={{ jobId: job.id }} className="group min-w-0">
                    <h2 className="font-display text-lg font-semibold group-hover:text-primary">{job.title}</h2>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{job.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-semibold text-foreground">
                        {job.currency} {job.budget_min}–{job.budget_max}
                      </span>
                      <span className="text-muted-foreground">
                         {ui("saved")} {formatDistanceToNowStrict(new Date(r.created_at))}  {ui("ago")} </span>
                      <Badge variant="secondary">{ui(job.status)}</Badge>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant="secondary">{ui(job.category)}</Badge>
                    <BookmarkButton jobId={job.id} />
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
