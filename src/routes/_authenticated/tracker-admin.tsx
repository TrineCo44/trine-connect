import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import {
  adminListStage, adminListDisputes, adminReconciliation,
  adminConfirmFunded, adminConfirmReleased, adminResolveDispute,
} from "@/lib/payments-tracker.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Coins, Send, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/tracker-admin")({
  head: () => ({ meta: [{"title": "Payment administration — Trine"}, {"name": "description", "content": "Review escrow milestones, disputes and platform payments on Trine."}, {"property": "og:title", "content": "Payment administration — Trine"}, {"property": "og:description", "content": "Review escrow milestones, disputes and platform payments on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: TrackerAdmin,
});

function TrackerAdmin() {
  const ui = useUi();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fundedFn = useServerFn(adminListStage);
  const approvedFn = useServerFn(adminListStage);
  const pendingFn = useServerFn(adminListStage);
  const dispFn = useServerFn(adminListDisputes);
  const reconFn = useServerFn(adminReconciliation);

  const { data: pending, error: pendErr, isLoading } = useQuery({
    queryKey: ["ta-pending"], queryFn: () => pendingFn({ data: { stage: "pending" } }), retry: false,
  });
  const { data: funded } = useQuery({
    queryKey: ["ta-funded"], queryFn: () => fundedFn({ data: { stage: "funded" } }), retry: false, enabled: !pendErr,
  });
  const { data: approved } = useQuery({
    queryKey: ["ta-approved"], queryFn: () => approvedFn({ data: { stage: "approved" } }), retry: false, enabled: !pendErr,
  });
  const { data: disputes } = useQuery({
    queryKey: ["ta-disp"], queryFn: () => dispFn(), retry: false, enabled: !pendErr,
  });
  const { data: recon } = useQuery({
    queryKey: ["ta-recon"], queryFn: () => reconFn(), retry: false, enabled: !pendErr,
  });

  function refresh() {
    ["ta-pending", "ta-funded", "ta-approved", "ta-disp", "ta-recon"].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k] }));
  }

  if (isLoading) return <div className="p-10 text-muted-foreground">{t("common.loading")}</div>;
  if (pendErr) return <div className="p-10 text-destructive">{ui("Forbidden — admin only.")}</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">{t("trackerAdmin.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("trackerAdmin.subtitle")}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/reports-admin">{t("report.queueTitle")}</Link>
        </Button>
      </div>


      {/* Reconciliation */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(recon ?? {}).map(([cur, v]: any) => (
          <Card key={cur} className="p-4">
            <div className="text-xs text-muted-foreground">{t("trackerAdmin.walletBalance")} · {cur}</div>
            <div className="mt-1 font-display text-2xl font-bold">{cur} {v.net.toFixed(2)}</div>
            <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
              <div>{t("trackerAdmin.deposits")}: <span className="font-mono text-foreground">+{v.deposits.toFixed(2)}</span></div>
              <div>{t("trackerAdmin.payouts")}: <span className="font-mono text-foreground">-{v.payouts.toFixed(2)}</span></div>
              <div>{t("trackerAdmin.commission")}: <span className="font-mono text-success">{v.commission.toFixed(2)}</span></div>
            </div>
          </Card>
        ))}
        {!Object.keys(recon ?? {}).length && (
          <Card className="p-4 text-muted-foreground text-sm sm:col-span-2 lg:col-span-3">{t("trackerAdmin.noTx")}</Card>
        )}
      </div>

      <Tabs defaultValue="funded" className="mt-8">
        <TabsList className="w-full flex-wrap h-auto">
          <TabsTrigger value="pending">{t("trackerAdmin.pending")} ({pending?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="funded">{t("trackerAdmin.awaitingDelivery")} ({funded?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="approved">{t("trackerAdmin.awaitingPayout")} ({approved?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="disputes">{t("trackerAdmin.disputes")} ({disputes?.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-2">
          {(pending ?? []).map((m: any) => (
            <ConfirmDepositRow key={m.id} m={m} onDone={refresh} />
          ))}
          {!pending?.length && <EmptyCard />}
        </TabsContent>

        <TabsContent value="funded" className="mt-4 space-y-2">
          {(funded ?? []).map((m: any) => (
            <MilestoneAdminRow key={m.id} m={m} />
          ))}
          {!funded?.length && <EmptyCard />}
        </TabsContent>

        <TabsContent value="approved" className="mt-4 space-y-2">
          {(approved ?? []).map((m: any) => (
            <ConfirmPayoutRow key={m.id} m={m} onDone={refresh} />
          ))}
          {!approved?.length && <EmptyCard />}
        </TabsContent>

        <TabsContent value="disputes" className="mt-4 space-y-2">
          {(disputes ?? []).map((m: any) => (
            <ResolveDisputeRow key={m.id} m={m} onDone={refresh} />
          ))}
          {!disputes?.length && <EmptyCard />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyCard() {
  const ui = useUi();
  const { t } = useTranslation();
  return <Card className="p-6 text-center text-muted-foreground text-sm">{t("trackerAdmin.emptyQueue")}</Card>;
}

function MilestoneAdminRow({ m, action, tone }: { m: any; action?: React.ReactNode; tone?: string }) {
  const ui = useUi();
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <div className="text-sm font-semibold">{m.job?.title} · {m.title}</div>
        <div className="text-xs text-muted-foreground">
          {m.client?.display_name ?? "—"} → {m.freelancer?.display_name ?? "—"}
        </div>
        {(m.client?.wallet_number || m.freelancer?.wallet_number) && (
          <div className="mt-1 text-xs text-muted-foreground">
            {m.client?.wallet_number && <>{ui("Client:")} <span className="font-mono">{m.client.wallet_number}</span> · </>}
            {m.freelancer?.wallet_number && <>{ui("Freelancer:")} <span className="font-mono">{m.freelancer.wallet_number}</span></>}
          </div>
        )}
      </div>
      <div className={`font-mono text-sm font-semibold ${tone ?? ""}`}>
        {m.job?.currency} {Number(m.amount).toFixed(2)}
      </div>
      {action}
    </Card>
  );
}

function ConfirmDepositRow({ m, onDone }: { m: any; onDone: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const fn = useServerFn(adminConfirmFunded);
  const [open, setOpen] = useState(false);
  const [ref, setRef] = useState("");
  const clientFee = +(Number(m.amount) * 0.05).toFixed(2);
  const clientTotal = +(Number(m.amount) + clientFee).toFixed(2);
  const mut = useMutation({
    mutationFn: async () => fn({ data: { milestone_id: m.id, wallet_reference: ref } }),
    onSuccess: () => { toast.success(t("trackerAdmin.confirmedFunded")); setOpen(false); setRef(""); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? ui("Error")),
  });
  return (
    <MilestoneAdminRow m={m} action={
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size="sm"><Coins className="me-1 h-3.5 w-3.5" />{t("trackerAdmin.confirmDeposit")}</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("trackerAdmin.confirmDeposit")}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span>{ui("Freelancer amount")}</span><span className="font-mono">{m.job?.currency} {Number(m.amount).toFixed(2)}</span></div>
              <div className="flex justify-between"><span>{ui("Client platform fee (5%)")}</span><span className="font-mono">{m.job?.currency} {clientFee.toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-border pt-2 font-semibold"><span>{ui("Total client pays")}</span><span className="font-mono">{m.job?.currency} {clientTotal.toFixed(2)}</span></div>
            </div>
            <div>
              <Label>{t("trackerAdmin.walletReference")}</Label>
              <Input className="mt-1.5" value={ref} onChange={(e) => setRef(e.target.value)}
                placeholder={ui("TXN123456 / Vodafone Cash confirm")} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button disabled={mut.isPending || !ref} onClick={() => mut.mutate()}>{t("trackerAdmin.confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    } />
  );
}

function ConfirmPayoutRow({ m, onDone }: { m: any; onDone: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const fn = useServerFn(adminConfirmReleased);
  const [open, setOpen] = useState(false);
  const [ref, setRef] = useState("");
  const payout = Number(m.amount);
  const commission = 0;
  const mut = useMutation({
    mutationFn: async () => fn({ data: { milestone_id: m.id, wallet_reference: ref } }),
    onSuccess: () => { toast.success(t("trackerAdmin.releasedOk")); setOpen(false); setRef(""); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? ui("Error")),
  });
  return (
    <MilestoneAdminRow m={m} tone="text-warning" action={
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size="sm"><Send className="me-1 h-3.5 w-3.5" />{t("trackerAdmin.confirmPayout")}</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("trackerAdmin.confirmPayout")}</DialogTitle></DialogHeader>
          <div className="space-y-2 text-sm">
            <div>{t("trackerAdmin.freelancerReceives")}: <span className="font-mono font-semibold">{m.job?.currency} {payout.toFixed(2)}</span></div>
            <div>{ui("Freelancer commission (0%)")}: <span className="font-mono font-semibold text-success">{m.job?.currency} {commission.toFixed(2)}</span></div>
            {m.freelancer?.wallet_number && <div className="text-xs text-muted-foreground">{ui("Send to:")} <span className="font-mono">{m.freelancer.wallet_number}</span></div>}
            <div className="pt-2">
              <Label>{t("trackerAdmin.walletReference")}</Label>
              <Input className="mt-1.5" value={ref} onChange={(e) => setRef(e.target.value)} placeholder={ui("TXN reference")} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button disabled={mut.isPending || !ref} onClick={() => mut.mutate()}>{t("trackerAdmin.confirmRelease")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    } />
  );
}

function ResolveDisputeRow({ m, onDone }: { m: any; onDone: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const fn = useServerFn(adminResolveDispute);
  const [open, setOpen] = useState(false);
  const [favor, setFavor] = useState<"client" | "freelancer" | "neither">("neither");
  const [note, setNote] = useState("");
  const mut = useMutation({
    mutationFn: async () => fn({ data: {
      milestone_id: m.id,
      in_favor_of: favor,
      note: note || undefined,
    } }),
    onSuccess: () => { toast.success(t("trackerAdmin.disputeResolved")); setOpen(false); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? ui("Error")),
  });
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {m.job?.title} · {m.title}
            <Badge variant="destructive">{t("tracker.disputed")}</Badge>
            <Badge variant="outline" className="capitalize">{m.stage}</Badge>
            {m.dispute_category && <Badge variant="secondary">{t(`dispute.reasons.${m.dispute_category}`)}</Badge>}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {t("trackerAdmin.client")}: {m.client?.display_name ?? m.job?.client_id?.slice(0, 8) ?? "—"}
            {" · "}{t("trackerAdmin.freelancer")}: {m.freelancer?.display_name ?? "—"}
            {" · "}<span className="font-mono text-foreground">{m.job?.currency} {Number(m.amount).toFixed(2)}</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {t("dispute.raisedBy")}: {m.raised_by?.display_name ?? "—"}
            {m.dispute_raised_at && <> · {new Date(m.dispute_raised_at).toLocaleString()}</>}
          </div>
          {m.dispute_reason && <div className="mt-2 rounded bg-destructive/10 p-2 text-xs">{m.dispute_reason}</div>}
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline"><ShieldCheck className="me-1 h-3.5 w-3.5" />{t("trackerAdmin.resolve")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t("trackerAdmin.resolveDispute")}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("dispute.resolveInFavor")}</Label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  <Button type="button" size="sm" variant={favor === "client" ? "default" : "outline"} onClick={() => setFavor("client")}>{t("trackerAdmin.client")}</Button>
                  <Button type="button" size="sm" variant={favor === "freelancer" ? "default" : "outline"} disabled={!m.job?.freelancer_id} onClick={() => setFavor("freelancer")}>{t("trackerAdmin.freelancer")}</Button>
                  <Button type="button" size="sm" variant={favor === "neither" ? "default" : "outline"} onClick={() => setFavor("neither")}>{t("trackerAdmin.neither")}</Button>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{t("dispute.penaltyHint")}</p>
              </div>
              <div>
                <Label>{t("dispute.resolutionNote")}</Label>
                <Textarea rows={3} className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <Button disabled={mut.isPending} onClick={() => mut.mutate()}>{t("trackerAdmin.resolve")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Card>
  );
}

