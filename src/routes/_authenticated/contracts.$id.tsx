import { useUi } from "@/i18n/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import {
  getContract, addMilestone, fundMilestone, approveMilestone, openDispute,
  requestMutualCancellation, respondMutualCancellation,
} from "@/lib/contracts.functions";
import { listSubmissions } from "@/lib/work.functions";
import { SubmitWorkDialog, RequestChangesDialog } from "@/components/work/submit-work-dialog";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ContractVideoMeeting } from "@/components/contracts/contract-video-meeting";
import { Plus, Coins, CheckCircle2, AlertTriangle, FileDown, Link2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/contracts/$id")({
  head: () => ({ meta: [{"title": "Contract details — Trine"}, {"name": "description", "content": "Manage contract milestones, work submissions, revisions and payments."}, {"property": "og:title", "content": "Contract details — Trine"}, {"property": "og:description", "content": "Manage contract milestones, work submissions, revisions and payments."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: ContractDetail,
});

function ContractDetail() {
  const ui = useUi();
  const { id } = Route.useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const fn = useServerFn(getContract);
  const addFn = useServerFn(addMilestone);
  const fundFn = useServerFn(fundMilestone);
  const subsFn = useServerFn(listSubmissions);
  const approveFn = useServerFn(approveMilestone);
  const disputeFn = useServerFn(openDispute);
  const requestCancellationFn = useServerFn(requestMutualCancellation);
  const respondCancellationFn = useServerFn(respondMutualCancellation);

  const { data: c } = useQuery({ queryKey: ["contract", id], queryFn: () => fn({ data: { id } }) });
  const { data: subs } = useQuery({ queryKey: ["contract-subs", id], queryFn: () => subsFn({ data: { contract_id: id } }) });

  const [msTitle, setMsTitle] = useState("");
  const [msAmount, setMsAmount] = useState(0);
  const [msDue, setMsDue] = useState("");
  const [openAdd, setOpenAdd] = useState(false);

  function refresh() { qc.invalidateQueries({ queryKey: ["contract", id] }); qc.invalidateQueries({ queryKey: ["contract-subs", id] }); }

  if (!c) return <div className="p-10 text-center text-muted-foreground">{t("common.loading")}</div>;
  const isClient = user?.id === c.client_id;
  const isFreelancer = user?.id === c.freelancer_id;
  const other = isClient ? c.freelancer : c.client;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="mb-6 rounded-[2rem] border border-primary/15 bg-gradient-to-br from-card via-card to-accent/60 p-6 shadow-soft sm:p-8"><div className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary/70">TRINE WORKSPACE</div><div className="mt-2 text-sm font-medium text-muted-foreground">{t("contract.title")}</div>
      <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">{ui("With")} {other?.display_name}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><span className="rounded-full bg-background/80 px-3 py-1.5 font-semibold text-foreground">{c.currency} {c.total_amount}</span><Badge variant="secondary">{ui(c.status)}</Badge></div></div>
      {isClientOrFreelancer(user?.id, c.client_id, c.freelancer_id) && c.status === "active" && <ContractVideoMeeting contractId={c.id} />}

      {isClientOrFreelancer(user?.id, c.client_id, c.freelancer_id) && c.status === "active" && (
        <div className="mt-4 rounded-2xl border border-border/60 bg-card/80 p-5 shadow-soft">
          {c.cancellationRequest?.status === "pending" ? (
            c.cancellationRequest.requested_by === user?.id ? (
              <p className="text-sm text-muted-foreground">{t("contract.cancellation.waiting")}</p>
            ) : (
              <div className="space-y-3">
                <p className="text-sm"><strong>{t("contract.cancellation.requested")}</strong> {c.cancellationRequest.reason}</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={async () => {
                    if (!window.confirm(t("contract.cancellation.acceptPrompt"))) return;
                    try {
                      const result = await respondCancellationFn({ data: { cancellation_id: c.cancellationRequest!.id, accept: true } });
                      toast.success(t("contract.cancellation.accepted", {
                        currency: c.currency, amount: Number(result.refunded).toFixed(2),
                      }));
                      refresh();
                    } catch (e: any) { toast.error(e?.message ?? t("contract.cancellation.error")); }
                  }}>{t("contract.cancellation.accept")}</Button>
                  <Button size="sm" variant="outline" onClick={async () => {
                    try {
                      await respondCancellationFn({ data: { cancellation_id: c.cancellationRequest!.id, accept: false } });
                      toast.success(t("contract.cancellation.declined"));
                      refresh();
                    } catch (e: any) { toast.error(e?.message ?? t("contract.cancellation.error")); }
                  }}>{t("contract.cancellation.decline")}</Button>
                </div>
              </div>
            )
          ) : !c.cancellationRequest || c.cancellationRequest.status === "rejected" ? (
            <Button variant="outline" size="sm" onClick={async () => {
              const reason = window.prompt(t("contract.cancellation.requestPrompt"));
              if (!reason || reason.trim().length < 10) return;
              try {
                await requestCancellationFn({ data: { contract_id: c.id, reason: reason.trim() } });
                toast.success(t("contract.cancellation.sent"));
                refresh();
              } catch (e: any) { toast.error(e?.message ?? t("contract.cancellation.error")); }
            }}>{t("contract.cancellation.request")}</Button>
          ) : null}
        </div>
      )}

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{t("contract.milestones")}</h2>
        {isClient && (
          <Dialog open={openAdd} onOpenChange={setOpenAdd}>
            <DialogTrigger asChild><Button variant="outline" size="sm"><Plus className="me-1 h-4 w-4" />{t("contract.addMilestone")}</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{t("contract.addMilestone")}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>{t("contract.milestoneTitle")}</Label><Input className="mt-1.5" value={msTitle} onChange={(e) => setMsTitle(e.target.value)} /></div>
                <div><Label>{t("contract.amount")} ({c.currency})</Label><Input type="number" className="mt-1.5" value={msAmount || ""} onChange={(e) => setMsAmount(Number(e.target.value))} /></div>
                <div><Label>{t("contract.dueDate")}</Label><Input type="date" className="mt-1.5" value={msDue} onChange={(e) => setMsDue(e.target.value)} /></div>
                <Button className="w-full" onClick={async () => {
                  await addFn({ data: { contract_id: c.id, title: msTitle, amount: msAmount, due_date: msDue || null } });
                  setOpenAdd(false); setMsTitle(""); setMsAmount(0); setMsDue(""); refresh();
                }}>{t("contract.save")}</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {c.milestones.map((m: any) => {
          const clientFee = +(Number(m.amount) * 0.05).toFixed(2);
          const freelancerFee = +(Number(m.amount) * 0.05).toFixed(2);
          const receives = +(Number(m.amount) - freelancerFee).toFixed(2);
          const pays = +(Number(m.amount) + clientFee).toFixed(2);
          return (
            <Card key={m.id} className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold">{m.title}</div>
                  {m.description && <div className="mt-1 text-sm text-muted-foreground">{m.description}</div>}
                  <div className="mt-2 text-sm">
                    <span className="font-semibold">{c.currency} {m.amount}</span>
                    <span className="mx-2 text-muted-foreground">·</span>
                    <Badge variant="secondary">{t(`contract.status.${m.status}`)}</Badge>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  {isClient && m.status === "pending" && (
                    <Button size="sm" onClick={async () => { try { await fundFn({ data: { milestone_id: m.id } }); toast.success(ui("Funded")); refresh(); } catch (e: any) { toast.error(e.message); } }}>
                      <Coins className="me-1 h-3.5 w-3.5" /> {t("contract.fund")} ({c.currency} {pays})
                    </Button>
                  )}
                  {isFreelancer && m.status === "funded" && (
                    <SubmitWorkDialog milestoneId={m.id} revision={m.revision_count ?? 0} onDone={refresh} />
                  )}
                  {isClient && m.status === "submitted" && (<>
                    <Button size="sm" onClick={async () => { try { await approveFn({ data: { milestone_id: m.id } }); toast.success(ui("Approved — payment released")); refresh(); } catch (e: any) { toast.error(e.message); } }}>
                      <CheckCircle2 className="me-1 h-3.5 w-3.5" /> {t("contract.approve")}
                    </Button>
                    <RequestChangesDialog milestoneId={m.id} onDone={refresh} />
                  </>)}
                  {(m.status === "funded" || m.status === "submitted") && (
                    <Button size="sm" variant="outline" onClick={async () => {
                      const reason = window.prompt("Reason for dispute?"); if (!reason || reason.length < 10) return;
                      await disputeFn({ data: { milestone_id: m.id, reason } }); refresh();
                    }}>
                      <AlertTriangle className="me-1 h-3.5 w-3.5" /> {t("contract.openDispute")}
                    </Button>
                  )}
                </div>
              </div>
              {(subs ?? []).filter((s: any) => s.milestone_id === m.id).length > 0 && (
                <div className="mt-4 space-y-2 border-t border-border/60 pt-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{ui("Deliveries")}</div>
                  {(subs ?? []).filter((s: any) => s.milestone_id === m.id).map((s: any) => (
                    <div key={s.id} className="rounded-lg border border-border/60 p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{s.round > 1 ? ui("Revision #{{number}}", { number: s.round - 1 }) : ui("Original delivery")}</span>
                        <Badge variant={s.status === "approved" ? "default" : s.status === "changes_requested" ? "destructive" : "secondary"}>
                          {s.status === "approved" ? ui("Approved") : s.status === "changes_requested" ? ui("Changes requested") : ui("Awaiting review")}
                        </Badge>
                        <span className="text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString()}</span>
                      </div>
                      {s.note && <p className="mt-2 whitespace-pre-wrap">{s.note}</p>}
                      {(s.links.length > 0 || s.files.length > 0) && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {s.links.map((l: string) => <a key={l} href={l} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 text-xs text-primary hover:underline"><Link2 className="h-3 w-3" />{l.replace(/^https?:\/\//, "").slice(0, 40)}</a>)}
                          {s.files.map((f: any, i: number) => f.url && <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 text-xs text-primary hover:underline"><FileDown className="h-3 w-3" />{f.name}</a>)}
                        </div>
                      )}
                      {s.client_feedback && <div className="mt-2 rounded bg-destructive/10 p-2 text-xs"><span className="font-semibold">{ui("Client feedback:")}</span> {s.client_feedback}</div>}
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                <div>{t("contract.youPay")}: <span className="font-semibold text-foreground">{c.currency} {pays}</span></div>
                <div>{t("contract.youReceive")}: <span className="font-semibold text-foreground">{c.currency} {receives}</span></div>
              </div>
            </Card>
          );
        })}
        {!c.milestones.length && <Card className="rounded-2xl border-dashed bg-card/70 p-10 text-center text-muted-foreground shadow-none">{ui("No milestones yet.")}</Card>}
      </div>
    </div>
  );
}

function isClientOrFreelancer(userId: string | undefined, clientId: string, freelancerId: string) {
  return !!userId && (userId === clientId || userId === freelancerId);
}
