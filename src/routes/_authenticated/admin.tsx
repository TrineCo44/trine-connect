import { useUi } from "@/i18n/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { adminListDisputes, adminResolveDispute, getAdminOverview, getTrinePayAdminOverview } from "@/lib/admin.functions";
import { adminListWithdrawals, adminUpdateWithdrawal } from "@/lib/payouts.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useTranslation } from "@/i18n/use-translation";
import { toast } from "sonner";
import { allowedWithdrawalStatuses, type WithdrawalStatus } from "@/lib/withdrawal-state";
import { TrineAiAdminPanel } from "@/components/admin/trine-ai-admin-panel";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{"title": "Administration — Trine"}, {"name": "description", "content": "Manage platform accounts and payment operations on Trine."}, {"property": "og:title", "content": "Administration — Trine"}, {"property": "og:description", "content": "Manage platform accounts and payment operations on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: AdminPage,
});

const STATUSES: readonly WithdrawalStatus[] = ["pending", "processing", "completed", "rejected"];
type Status = WithdrawalStatus;
const STATUS_VARIANT: Record<Status, "default" | "secondary" | "outline" | "destructive"> = {
  pending: "secondary", processing: "default", completed: "outline", rejected: "destructive",
};

function AdminPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fn = useServerFn(getAdminOverview);
  const trinePayFn = useServerFn(getTrinePayAdminOverview);
  const disputesFn = useServerFn(adminListDisputes);
  const resolveDisputeFn = useServerFn(adminResolveDispute);
  const listFn = useServerFn(adminListWithdrawals);
  const updateFn = useServerFn(adminUpdateWithdrawal);
  const [filter, setFilter] = useState<Status | "all">("all");

  const { data, error, isLoading } = useQuery({ queryKey: ["admin-overview"], queryFn: () => fn(), retry: false });
  const { data: trinePay, isLoading: trinePayLoading } = useQuery({
    queryKey: ["admin-trine-pay"],
    queryFn: () => trinePayFn(),
    retry: false,
    enabled: !error,
  });
  const { data: disputes } = useQuery({
    queryKey: ["admin-disputes"],
    queryFn: () => disputesFn(),
    retry: false,
    enabled: !error,
  });
  const { data: withdrawals } = useQuery({
    queryKey: ["admin-withdrawals", filter],
    queryFn: () => listFn({ data: filter === "all" ? {} : { status: filter } }),
    retry: false,
    enabled: !error,
  });

  if (isLoading) return <div className="p-10 text-muted-foreground">{t("common.loading")}</div>;
  if (error) return <div className="p-10 text-destructive">{ui("Forbidden — admin only.")}</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{t("admin.title")}</h1>
      <p className="mt-1 text-muted-foreground">{t("admin.kpis")}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5"><div className="text-xs text-muted-foreground">{t("admin.activeContracts")}</div><div className="mt-2 font-display text-2xl font-bold">{data?.activeContracts}</div></Card>
        <Card className="p-5"><div className="text-xs text-muted-foreground">{t("admin.openDisputes")}</div><div className="mt-2 font-display text-2xl font-bold">{data?.openDisputes}</div></Card>
        <Card className="p-5"><div className="text-xs text-muted-foreground">{t("admin.gmv")}</div><div className="mt-2 space-y-0.5 text-sm">{Object.entries(data?.gmv ?? {}).map(([cur, v]) => <div key={cur}><span className="font-semibold">{cur}</span> {Number(v).toFixed(2)}</div>)}</div></Card>
        <Card className="p-5"><div className="text-xs text-muted-foreground">{t("admin.commission")}</div><div className="mt-2 space-y-0.5 text-sm">{Object.entries(data?.commission ?? {}).map(([cur, v]) => <div key={cur}><span className="font-semibold">{cur}</span> {Number(v).toFixed(2)}</div>)}</div></Card>
      </div>

      <section className="mt-10">
        <h2 className="mb-3 font-display text-xl font-semibold">{ui("Open disputes")}</h2>
        <div className="space-y-2">
          {(disputes ?? []).map((dispute: any) => (
            <DisputeRow
              key={dispute.id}
              dispute={dispute}
              resolveFn={resolveDisputeFn}
              onDone={() => {
                qc.invalidateQueries({ queryKey: ["admin-disputes"] });
                qc.invalidateQueries({ queryKey: ["admin-overview"] });
                qc.invalidateQueries({ queryKey: ["wallet"] });
                qc.invalidateQueries({ queryKey: ["transactions"] });
              }}
            />
          ))}
          {!disputes?.length && <Card className="p-5 text-sm text-muted-foreground">{ui("No open disputes.")}</Card>}
        </div>
      </section>

      <div className="mt-10 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{t("admin.withdrawals")}</h2>
        <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("admin.allStatuses")}</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s} value={s}>{t(`withdraw.status.${s}`)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="mt-3 space-y-2">
        {(withdrawals ?? []).map((w: any) => (
          <WithdrawalRow key={w.id} w={w} onDone={() => qc.invalidateQueries({ queryKey: ["admin-withdrawals"] })} updateFn={updateFn} />
        ))}
        {!withdrawals?.length && <Card className="p-6 text-muted-foreground">{t("withdraw.noHistory")}</Card>}
      </div>

<section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">{ui("TRINE Pay operations")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{ui("Read-only payment, provider, webhook and ledger monitoring.")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{ui("Provider registry controls new routing only; existing Paymob checkout keeps its current configuration.")}</p>
          </div>
          <Badge variant="outline">{ui("No secrets or raw webhook payloads are shown here.")}</Badge>
        </div>
        {trinePayLoading ? (
          <Card className="mt-3 p-5 text-sm text-muted-foreground">{t("common.loading")}</Card>
        ) : !trinePay?.available ? (
          <Card className="mt-3 p-5 text-sm text-muted-foreground">
            {ui(trinePay?.message ?? "TRINE Pay migrations must be applied before this dashboard is available.")}
          </Card>
        ) : (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4"><div className="text-xs text-muted-foreground">{ui("Payment providers")}</div><div className="mt-1 font-display text-2xl font-bold">{trinePay.providers.length}</div></Card>
              <Card className="p-4"><div className="text-xs text-muted-foreground">{ui("Payment intents")}</div><div className="mt-1 font-display text-2xl font-bold">{trinePay.intents.length}</div></Card>
              <Card className="p-4"><div className="text-xs text-muted-foreground">{ui("Webhook events")}</div><div className="mt-1 font-display text-2xl font-bold">{trinePay.events.length}</div></Card>
              <Card className="p-4"><div className="text-xs text-muted-foreground">{ui("Ledger journals")}</div><div className="mt-1 font-display text-2xl font-bold">{trinePay.journals.length}</div></Card>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <Card className="p-4">
                <h3 className="font-semibold">{ui("Payment providers")}</h3>
                <div className="mt-3 space-y-3">
                  {trinePay.providers.map((provider: any) => (
                    <div key={provider.code} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3 last:border-0 last:pb-0">
                      <div className="min-w-0">
                        <div className="font-medium">{provider.display_name}</div>
                        <div className="text-xs text-muted-foreground">{provider.code} · {ui(provider.provider_type)} · {ui(provider.environment)}</div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={provider.enabled ? "default" : "secondary"}>{ui(provider.enabled ? "Enabled" : "Disabled")}</Badge>
                        <Badge variant={provider.live_approved ? "outline" : "secondary"}>{ui(provider.live_approved ? "Live approved" : "Sandbox / not approved")}</Badge>
                      </div>
                    </div>
                  ))}
                  {!trinePay.providers.length && <p className="text-sm text-muted-foreground">{ui("No providers registered yet.")}</p>}
                </div>
              </Card>

              <Card className="p-4">
                <h3 className="font-semibold">{ui("Webhook events")}</h3>
                <div className="mt-3 space-y-3">
                  {trinePay.events.map((event: any) => (
                    <div key={event.id} className="border-b border-border/60 pb-3 last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{event.provider_code} · {event.event_type}</span>
                        <Badge variant={event.signature_verified ? "outline" : "destructive"}>{ui(event.signature_verified ? "Signature verified" : "Signature not verified")}</Badge>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{ui(event.processing_status)} · {new Date(event.received_at).toLocaleString()}</div>
                    </div>
                  ))}
                  {!trinePay.events.length && <p className="text-sm text-muted-foreground">{ui("No webhook events yet.")}</p>}
                </div>
              </Card>

              <Card className="p-4">
                <h3 className="font-semibold">{ui("Payment intents")}</h3>
                <div className="mt-3 space-y-3">
                  {trinePay.intents.map((intent: any) => (
                    <div key={intent.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3 last:border-0 last:pb-0">
                      <div className="min-w-0">
                        <div className="font-medium">{intent.provider_code} · {intent.client_reference}</div>
                        <div className="text-xs text-muted-foreground">{new Date(intent.created_at).toLocaleString()}</div>
                      </div>
                      <div className="text-end">
                        <div className="font-mono text-sm">{intent.currency} {Number(intent.amount).toFixed(2)}</div>
                        <Badge variant="secondary">{ui(intent.status)}</Badge>
                      </div>
                    </div>
                  ))}
                  {!trinePay.intents.length && <p className="text-sm text-muted-foreground">{ui("No payment intents yet.")}</p>}
                </div>
              </Card>

              <Card className="p-4">
                <h3 className="font-semibold">{ui("Ledger journals")}</h3>
                <div className="mt-3 space-y-3">
                  {trinePay.journals.map((journal: any) => (
                    <div key={journal.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3 last:border-0 last:pb-0">
                      <div className="min-w-0">
                        <div className="font-medium">{journal.journal_reference}</div>
                        <div className="text-xs text-muted-foreground">{journal.source_type} · {journal.currency}</div>
                      </div>
                      <Badge variant={journal.status === "posted" ? "outline" : "secondary"}>{ui(journal.status === "posted" ? "Posted" : "Draft")}</Badge>
                    </div>
                  ))}
                  {!trinePay.journals.length && <p className="text-sm text-muted-foreground">{ui("No ledger journals yet.")}</p>}
                </div>
              </Card>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{ui("Provider activation remains disabled until onboarding and legal approval are complete.")}</p>
          </>
        )}
      </section>

      <TrineAiAdminPanel />

      <h2 className="mt-10 mb-4 font-display text-xl font-semibold">{t("admin.recentTx")}</h2>
      <Card className="divide-y divide-border">
        {(data?.recentTransactions ?? []).map((tx: any) => (
          <div key={tx.id} className="flex items-center justify-between p-4 text-sm">
            <div>
              <div className="font-medium">{t(`wallet.kind.${tx.kind}`)}</div>
              <div className="text-xs text-muted-foreground">{new Date(tx.created_at).toLocaleString()}</div>
            </div>
            <div className="font-mono">{tx.currency} {Number(tx.amount).toFixed(2)}</div>
          </div>
        ))}
      </Card>
    </div>
  );
}

function DisputeRow({ dispute, resolveFn, onDone }: { dispute: any; resolveFn: any; onDone: () => void }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [decision, setDecision] = useState<"release" | "refund">("release");
  const [refundClientFee, setRefundClientFee] = useState(false);
  const [note, setNote] = useState("");
  const mutation = useMutation({
    mutationFn: () => resolveFn({ data: {
      id: dispute.id,
      decision,
      refund_client_fee: decision === "refund" && refundClientFee,
      resolution_note: note,
    } }),
    onSuccess: (result: any) => {
      toast.success(result?.decision === "release" ? ui("Funds released to freelancer") : ui("Funds refunded to client"));
      setOpen(false);
      setNote("");
      onDone();
    },
    onError: (error: any) => toast.error(error?.message ?? ui("Error")),
  });

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold">{dispute.contract?.job?.title ?? ui("Contract")} · {dispute.milestone?.title ?? ui("Milestone")}</div>
        <Badge variant="destructive">{ui("Open")}</Badge>
      </div>
      <div className="text-sm text-muted-foreground">
        {dispute.milestone?.currency ?? "USD"} {Number(dispute.milestone?.amount ?? 0).toFixed(2)}
        {" · "}{ui("Client")}: {dispute.contract?.client?.display_name ?? "—"}
        {" · "}{ui("Freelancer")}: {dispute.contract?.freelancer?.display_name ?? "—"}
      </div>
      <p className="whitespace-pre-wrap text-sm">{dispute.reason}</p>
      <p className="text-xs text-muted-foreground">{new Date(dispute.created_at).toLocaleString()}</p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button size="sm" variant="outline">{ui("Resolve dispute")}</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>{ui("Resolve milestone dispute")}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{ui("Decision")}</Label>
              <Select value={decision} onValueChange={(value) => {
                setDecision(value as "release" | "refund");
                if (value !== "refund") setRefundClientFee(false);
              }}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="release">{ui("Release escrow to freelancer")}</SelectItem>
                  <SelectItem value="refund">{ui("Refund escrow to client")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {decision === "refund" && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={refundClientFee} onChange={(event) => setRefundClientFee(event.target.checked)} />
                {ui("Also refund the 5% client platform fee")}
              </label>
            )}
            <div>
              <Label>{ui("Resolution note")}</Label>
              <Textarea rows={4} className="mt-1.5" value={note} onChange={(event) => setNote(event.target.value)}
                placeholder={ui("Explain the reason for this decision...")} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{ui("Cancel")}</Button>
            <Button disabled={mutation.isPending || note.trim().length < 10} onClick={() => mutation.mutate()}>
              {mutation.isPending ? ui("Saving...") : ui("Confirm resolution")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function WithdrawalRow({ w, onDone, updateFn }: { w: any; onDone: () => void; updateFn: any }) {
  const ui = useUi();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>(w.status);
  const [note, setNote] = useState(w.admin_note ?? "");
  const mut = useMutation({
    mutationFn: async () => updateFn({ data: { id: w.id, status, admin_note: note || undefined } }),
    onSuccess: () => { toast.success(ui("Updated")); setOpen(false); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? ui("Error")),
  });
  return (
    <Card className="flex items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {w.currency} {Number(w.amount).toFixed(2)}
          <Badge variant={STATUS_VARIANT[w.status as Status] ?? "secondary"}>{t(`withdraw.status.${w.status}`)}</Badge>
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {w.user?.display_name ?? w.user_id.slice(0, 8)} · {t(`withdraw.methods.${w.method_type}`)} · {w.account_identifier}
        </div>
        <div className="text-xs text-muted-foreground">{new Date(w.requested_at).toLocaleString()}</div>
        {w.admin_note && <div className="mt-1 text-xs">{w.admin_note}</div>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button size="sm" variant="outline">{t("admin.manage")}</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("admin.manageWithdrawal")}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("admin.status")}</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {allowedWithdrawalStatuses(w.status as Status).map((s) => <SelectItem key={s} value={s}>{t(`withdraw.status.${s}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("admin.noteRef")}</Label>
              <Textarea rows={3} className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)}
                placeholder={ui("Transaction reference or reason...")} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button disabled={mut.isPending} onClick={() => mut.mutate()}>
              {mut.isPending ? t("common.loading") : t("admin.saveUpdate")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
