import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useUi } from "@/i18n/ui";
import { myJobAlerts, setJobAlertActive } from "@/lib/marketplace.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/job-alerts")({
  head: () => ({ meta: [{ title: "Job alerts — Trine" }] }),
  component: JobAlertsPage,
});

function JobAlertsPage() {
  const ui = useUi();
  const qc = useQueryClient();
  const listFn = useServerFn(myJobAlerts);
  const updateFn = useServerFn(setJobAlertActive);
  const { data = [], isLoading } = useQuery({
    queryKey: ["my-job-alerts"],
    queryFn: () => listFn(),
  });
  const update = useMutation({
    mutationFn: (item: { id: string; active: boolean }) => updateFn({ data: item }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-job-alerts"] });
      toast.success(ui("Job alert updated."));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{ui("Job alerts")}</h1>
      <p className="mt-2 text-muted-foreground">{ui("Manage the searches you want TRINE to watch for new jobs.")}</p>
      <div className="mt-6 space-y-3">
        {isLoading ? (
          <Card className="h-24 animate-pulse bg-muted/50" />
        ) : data.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            {ui("No job alerts yet. Save a keyword or category from the jobs page.")}
          </Card>
        ) : data.map((alert) => (
          <Card key={alert.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="min-w-0">
              <p className="font-semibold">{alert.query || ui("Any keyword")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{alert.category === "all" ? ui("All categories") : ui(alert.category)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{alert.active ? ui("Active") : ui("Paused")}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => update.mutate({ id: alert.id, active: !alert.active })} disabled={update.isPending}>
              {alert.active ? ui("Pause alert") : ui("Resume alert")}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
