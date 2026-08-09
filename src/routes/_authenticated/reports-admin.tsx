import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminListReports, adminUpdateReport } from "@/lib/reports.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Flag, ShieldCheck, XCircle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reports-admin")({
  component: ReportsAdmin,
  head: () => ({
    meta: [
      { title: "Reports queue · Trine admin" },
      { name: "description", content: "Review flagged profiles and job listings reported by the Trine community." },
      { property: "og:title", content: "Reports queue · Trine admin" },
      { property: "og:description", content: "Review flagged profiles and job listings reported by the Trine community." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type Status = "open" | "reviewed" | "dismissed";

function ReportsAdmin() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Status>("open");
  const listFn = useServerFn(adminListReports);
  const qc = useQueryClient();

  const { data, error, isLoading } = useQuery({
    queryKey: ["reports-admin", tab],
    queryFn: () => listFn({ data: { status: tab } }),
    retry: false,
  });

  function refresh() { qc.invalidateQueries({ queryKey: ["reports-admin"] }); }

  if (isLoading) return <div className="p-10 text-muted-foreground">{t("common.loading")}</div>;
  if (error) return <div className="p-10 text-destructive">Forbidden — admin only.</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">{t("report.queueTitle")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("report.queueSubtitle")}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/tracker-admin">{t("nav.trackerAdmin")}</Link>
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Status)} className="mt-6">
        <TabsList>
          <TabsTrigger value="open">{t("report.statusOpen")}</TabsTrigger>
          <TabsTrigger value="reviewed">{t("report.statusReviewed")}</TabsTrigger>
          <TabsTrigger value="dismissed">{t("report.statusDismissed")}</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="mt-4 space-y-3">
          {(data ?? []).map((r: any) => <ReportRow key={r.id} r={r} onDone={refresh} />)}
          {!data?.length && (
            <Card className="p-8 text-center text-sm text-muted-foreground">{t("report.emptyQueue")}</Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ReportRow({ r, onDone }: { r: any; onDone: () => void }) {
  const { t } = useTranslation();
  const fn = useServerFn(adminUpdateReport);
  const [note, setNote] = useState(r.admin_note ?? "");
  const mut = useMutation({
    mutationFn: async (status: "reviewed" | "dismissed") =>
      fn({ data: { report_id: r.id, status, admin_note: note || undefined } }),
    onSuccess: () => { toast.success(t("report.updated")); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? "Error"),
  });

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <Flag className="h-3.5 w-3.5 text-destructive" />
            {t(`report.reasons.${r.reason}`)}
            <Badge variant={r.status === "open" ? "destructive" : "secondary"} className="capitalize">{r.status}</Badge>
          </div>
          <div className="mt-1.5 text-xs text-muted-foreground">
            {t("report.reportedBy")}: <span className="text-foreground">{r.reporter?.display_name ?? r.reporter_id.slice(0, 8)}</span>
            {" · "}{new Date(r.created_at).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {t("report.target")}:{" "}
            {r.reported_user_id ? (
              <Link to="/freelancers/$id" params={{ id: r.reported_user_id }} className="text-primary hover:underline">
                {r.reported_user?.display_name ?? r.reported_user_id.slice(0, 8)}
              </Link>
            ) : r.job ? (
              <Link to="/jobs/$jobId" params={{ jobId: r.reported_job_id }} className="text-primary hover:underline">
                {r.job.title}
              </Link>
            ) : "—"}
          </div>
          {r.note && <div className="mt-2 rounded bg-muted/50 p-2 text-xs">{r.note}</div>}
        </div>
      </div>

      <div className="mt-4">
        <Label className="text-xs">{t("report.adminNote")}</Label>
        <Textarea rows={2} className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={mut.isPending} onClick={() => mut.mutate("reviewed")}>
            <ShieldCheck className="me-1 h-3.5 w-3.5" />{t("report.markReviewed")}
          </Button>
          <Button size="sm" variant="outline" disabled={mut.isPending} onClick={() => mut.mutate("dismissed")}>
            <XCircle className="me-1 h-3.5 w-3.5" />{t("report.dismiss")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
