import { appLocale } from "@/i18n/dates";
import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { useAuth } from "@/hooks/use-auth";
import {
  listMyJobs, createJob, getMyTrustScore,
  markDelivered, approveMilestone, flagDispute,
} from "@/lib/payments-tracker.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Trash2, Upload, CheckCircle2, AlertTriangle, ShieldCheck, ShieldAlert, Clock } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { DISPUTE_REASONS } from "@/lib/reports";


export const Route = createFileRoute("/_authenticated/tracker")({
  head: () => ({ meta: [{"title": "Payment tracking — Trine"}, {"name": "description", "content": "Track milestones, escrow funding and payment releases on Trine."}, {"property": "og:title", "content": "Payment tracking — Trine"}, {"property": "og:description", "content": "Track milestones, escrow funding and payment releases on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: TrackerPage,
});

const STAGES = ["pending", "funded", "delivered", "approved", "released"] as const;
type Stage = (typeof STAGES)[number];

function stageIndex(s: Stage) { return STAGES.indexOf(s); }

function daysLeft(autoApproveAt: string | null | undefined): number | null {
  if (!autoApproveAt) return null;
  const ms = new Date(autoApproveAt).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

function TrustBadge({ score, verified }: { score: number; verified: boolean }) {
  const ui = useUi();
  const { t } = useTranslation();
  const tier = score >= 70 ? "high" : score < 30 ? "low" : "mid";
  const tone = tier === "high" ? "text-emerald-500" : tier === "low" ? "text-destructive" : "text-amber-500";
  return (
    <Card className="flex items-center justify-between gap-3 p-4">
      <div>
        <div className="text-xs text-muted-foreground">{t("tracker.trustScore")}</div>
        <div className={cn("mt-1 font-display text-2xl font-bold", tone)}>{score}</div>
      </div>
      <div className="flex flex-col items-end gap-1 text-xs">
        {verified ? (
          <Badge variant="outline" className="gap-1"><ShieldCheck className="h-3 w-3 text-emerald-500" />{t("tracker.verified")}</Badge>
        ) : (
          <Badge variant="secondary" className="gap-1"><ShieldAlert className="h-3 w-3" />{t("tracker.unverified")}</Badge>
        )}
        <span className="text-muted-foreground text-right max-w-[180px]">
          {tier === "low" && t("tracker.lowTierNote")}
          {tier === "high" && t("tracker.highTierNote")}
        </span>
      </div>
    </Card>
  );
}

function StageChain({ current, disputed }: { current: Stage; disputed: boolean }) {
  const ui = useUi();
  const { t } = useTranslation();
  const idx = stageIndex(current);
  return (
    <div className="mt-3">
      <div className="flex items-center">
        {STAGES.map((s, i) => {
          const done = i < idx;
          const active = i === idx;
          const isReleased = s === "released" && active;
          const color = disputed
            ? (i <= idx ? "bg-destructive border-destructive text-destructive-foreground" : "bg-muted border-border text-muted-foreground")
            : isReleased
              ? "bg-success border-success text-success-foreground"
              : done
                ? "bg-warning border-warning text-warning-foreground"
                : active
                  ? "bg-warning/30 border-warning text-warning"
                  : "bg-muted border-border text-muted-foreground";
          const line = i === 0 ? "" : (i <= idx
            ? (disputed ? "bg-destructive" : (isReleased || s === "released" ? "bg-success" : "bg-warning"))
            : "bg-border");
          return (
            <div key={s} className="flex flex-1 items-center first:flex-none">
              {i > 0 && <div className={cn("h-0.5 flex-1", line)} />}
              <div className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold", color)}>
                {i + 1}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
        {STAGES.map((s) => <span key={s} className="w-12 text-center first:text-left last:text-right">{t(`tracker.stage.${s}`)}</span>)}
      </div>
    </div>
  );
}

function TrackerPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const listFn = useServerFn(listMyJobs);
  const trustFn = useServerFn(getMyTrustScore);
  const { data: jobs } = useQuery({ queryKey: ["tracker-jobs"], queryFn: () => listFn() });
  const { data: trust } = useQuery({ queryKey: ["my-trust"], queryFn: () => trustFn() });

  function refresh() {
    qc.invalidateQueries({ queryKey: ["tracker-jobs"] });
    qc.invalidateQueries({ queryKey: ["my-trust"] });
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">{t("tracker.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("tracker.subtitle")}</p>
        </div>
        <NewJobButton onDone={refresh} />
      </div>

      {trust && (
        <div className="mt-6">
          <TrustBadge score={trust.trust_score ?? 50} verified={!!trust.id_verified} />
        </div>
      )}

      <div className="mt-6 space-y-4">
        {(jobs ?? []).map((j: any) => (
          <JobCard key={j.id} job={j} meId={user?.id} onDone={refresh} />
        ))}
        {jobs && !jobs.length && (
          <Card className="p-10 text-center text-muted-foreground">{t("tracker.empty")}</Card>
        )}
      </div>
    </div>
  );
}

function JobCard({ job, meId, onDone }: { job: any; meId?: string; onDone: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const releasedSum = job.milestones
    .filter((m: any) => m.stage === "released")
    .reduce((s: number, m: any) => s + Number(m.amount), 0);
  const pct = Number(job.total_amount) > 0 ? Math.round((releasedSum / Number(job.total_amount)) * 100) : 0;
  const isClient = job.client_id === meId;
  const isFreelancer = job.freelancer_id === meId;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-lg font-semibold">{job.title}</h3>
            <Badge variant="outline" className="capitalize">{job.status.replace("_", " ")}</Badge>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {t("tracker.between", {
              client: job.client?.display_name ?? "—",
              freelancer: job.freelancer?.display_name ?? t("tracker.unassigned"),
            })}
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-lg font-bold">{job.currency} {Number(job.total_amount).toFixed(2)}</div>
          <div className="text-xs text-muted-foreground">{pct}% {t("tracker.released")}</div>
        </div>
      </div>
      <Progress value={pct} className="mt-3 h-1.5" />

      <div className="mt-5 space-y-4">
        {job.milestones.map((m: any) => (
          <MilestoneRow key={m.id} m={m} job={job} isClient={isClient} isFreelancer={isFreelancer} onDone={onDone} />
        ))}
      </div>
    </Card>
  );
}

function MilestoneRow({ m, job, isClient, isFreelancer, onDone }:
  { m: any; job: any; isClient: boolean; isFreelancer: boolean; onDone: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const deliverFn = useServerFn(markDelivered);
  const approveFn = useServerFn(approveMilestone);
  const disputeFn = useServerFn(flagDispute);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState<string>(DISPUTE_REASONS[0].value);

  const canDeliver = isFreelancer && m.stage === "funded" && !m.dispute_flag;
  const canApprove = isClient && m.stage === "delivered" && !m.dispute_flag;
  const canDispute = (isClient || isFreelancer)
    && !m.dispute_flag
    && ["pending", "funded", "delivered", "approved"].includes(m.stage);

  const remaining = daysLeft(m.auto_approve_at);

  async function run(fn: () => Promise<any>, msg: string) {
    try { await fn(); toast.success(msg); onDone(); }
    catch (e: any) { toast.error(e?.message ?? ui("Error")); }
  }

  return (
    <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            {m.title}
            {m.dispute_flag && <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" />{t("tracker.disputed")}</Badge>}
          </div>
          {m.due_date && <div className="text-xs text-muted-foreground">{t("contract.dueDate")}: {m.due_date}</div>}
        </div>
        <div className="font-mono text-sm font-semibold">{job.currency} {Number(m.amount).toFixed(2)}</div>
      </div>

      <StageChain current={m.stage as Stage} disputed={m.dispute_flag} />

      {/* Auto-approve countdown */}
      {m.stage === "delivered" && !m.dispute_flag && remaining !== null && (
        <div className="mt-3 flex items-center gap-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-400">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          {remaining === 0
            ? t("tracker.autoApproveReady")
            : t("tracker.autoApproveCountdown", { days: remaining })}
        </div>
      )}

      {m.dispute_flag && m.dispute_reason && (
        <div className="mt-3 rounded border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
          {m.dispute_category && (
            <div className="font-semibold">
              {t(`dispute.reasons.${m.dispute_category}`)}
              {m.dispute_raised_at && <span className="opacity-70"> · {new Date(m.dispute_raised_at).toLocaleDateString(appLocale())}</span>}
            </div>
          )}
          <div className="mt-0.5">{m.dispute_reason}</div>
          <div className="mt-1 opacity-80">{t("dispute.blocked")}</div>
        </div>
      )}

      {!m.dispute_flag && m.dispute_resolved_at && (
        <div className="mt-3 rounded border border-border/60 bg-muted/40 p-2 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{t("dispute.resolvedLabel")}</span>{" "}
          {t(`dispute.favor.${m.dispute_resolved_in_favor ?? "neither"}`)}
          {m.dispute_resolution_note && <div className="mt-0.5">{m.dispute_resolution_note}</div>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {m.stage === "pending" && (
          <Badge variant="secondary" className="text-xs">{t("tracker.awaitingAdminFund")}</Badge>
        )}
        {m.stage === "approved" && (
          <Badge variant="secondary" className="text-xs">{t("tracker.awaitingAdminPayout")}</Badge>
        )}
        {canDeliver && (
          <Button size="sm" onClick={() => run(() => deliverFn({ data: { milestone_id: m.id } }), t("tracker.markedDelivered"))}>
            <Upload className="me-1 h-3.5 w-3.5" /> {t("tracker.markDelivered")}
          </Button>
        )}
        {canApprove && (
          <Button size="sm" onClick={() => run(() => approveFn({ data: { milestone_id: m.id } }), t("tracker.approved"))}>
            <CheckCircle2 className="me-1 h-3.5 w-3.5" /> {t("tracker.approve")}
          </Button>
        )}
        {canDispute && (
          <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline"><AlertTriangle className="me-1 h-3.5 w-3.5" />{t("tracker.raiseDispute")}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{t("tracker.raiseDispute")}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>{t("dispute.category")}</Label>
                  <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                    {DISPUTE_REASONS.map((r) => (
                      <Button key={r.value} type="button" size="sm"
                        variant={category === r.value ? "default" : "outline"}
                        className="justify-start text-xs"
                        onClick={() => setCategory(r.value)}>
                        {t(r.labelKey)}
                      </Button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label>{t("dispute.explanation")}</Label>
                  <Textarea rows={4} className="mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("tracker.disputeReasonPh")} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDisputeOpen(false)}>{t("common.cancel")}</Button>
                <Button variant="destructive" disabled={reason.trim().length < 10} onClick={async () => {
                  await run(() => disputeFn({ data: { milestone_id: m.id, category: category as any, reason } }), t("tracker.disputeRaised"));
                  setDisputeOpen(false); setReason("");
                }}>{t("tracker.raiseDispute")}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}

function NewJobButton({ onDone }: { onDone: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const createFn = useServerFn(createJob);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [freelancerId, setFreelancerId] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [milestones, setMilestones] = useState([{ title: "", amount: 0, due_date: "" }]);
  const total = milestones.reduce((s, m) => s + (Number(m.amount) || 0), 0);

  const mut = useMutation({
    mutationFn: async () => createFn({ data: {
      title, description: desc || undefined,
      freelancer_id: freelancerId.trim() || undefined,
      currency,
      milestones: milestones.map((m) => ({
        title: m.title, amount: Number(m.amount),
        due_date: m.due_date || null,
      })),
    } }),
    onSuccess: () => {
      toast.success(t("tracker.jobCreated")); setOpen(false); onDone();
      setTitle(""); setDesc(""); setFreelancerId(""); setMilestones([{ title: "", amount: 0, due_date: "" }]);
    },
    onError: (e: any) => toast.error(e?.message ?? ui("Error")),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus className="me-1 h-4 w-4" />{t("tracker.newJob")}</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t("tracker.newJob")}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>{t("jobs.fieldTitle")}</Label><Input className="mt-1.5" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div><Label>{t("jobs.fieldDescription")}</Label><Textarea rows={3} className="mt-1.5" value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>{t("jobs.fieldCurrency")}</Label><Input className="mt-1.5" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} /></div>
            <div><Label>{t("tracker.freelancerId")}</Label><Input className="mt-1.5" value={freelancerId} onChange={(e) => setFreelancerId(e.target.value)} placeholder={ui("uuid (optional)")} /></div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <Label>{t("contract.milestones")}</Label>
              <Button size="sm" variant="outline" type="button" onClick={() => setMilestones([...milestones, { title: "", amount: 0, due_date: "" }])}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="space-y-2">
              {milestones.map((m, i) => (
                <div key={i} className="grid grid-cols-[1fr_100px_130px_auto] gap-2">
                  <Input placeholder={t("contract.milestoneTitle")} value={m.title} onChange={(e) => {
                    const copy = [...milestones]; copy[i].title = e.target.value; setMilestones(copy);
                  }} />
                  <Input type="number" placeholder="0" value={m.amount || ""} onChange={(e) => {
                    const copy = [...milestones]; copy[i].amount = Number(e.target.value); setMilestones(copy);
                  }} />
                  <Input type="date" value={m.due_date} onChange={(e) => {
                    const copy = [...milestones]; copy[i].due_date = e.target.value; setMilestones(copy);
                  }} />
                  <Button size="icon" variant="ghost" type="button" disabled={milestones.length === 1}
                    onClick={() => setMilestones(milestones.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="mt-2 text-right text-sm text-muted-foreground">
              {t("tracker.total")}: <span className="font-mono font-semibold text-foreground">{currency} {total.toFixed(2)}</span>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
          <Button disabled={mut.isPending || !title || !milestones.every((m) => m.title && m.amount > 0)}
            onClick={() => mut.mutate()}>
            {mut.isPending ? t("common.loading") : t("tracker.createJob")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
