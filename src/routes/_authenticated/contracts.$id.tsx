import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getContract, addMilestone, fundMilestone, submitMilestone, approveMilestone, openDispute } from "@/lib/contracts.functions";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Coins, CheckCircle2, Upload, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/contracts/$id")({
  component: ContractDetail,
});

function ContractDetail() {
  const { id } = Route.useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const fn = useServerFn(getContract);
  const addFn = useServerFn(addMilestone);
  const fundFn = useServerFn(fundMilestone);
  const submitFn = useServerFn(submitMilestone);
  const approveFn = useServerFn(approveMilestone);
  const disputeFn = useServerFn(openDispute);

  const { data: c } = useQuery({ queryKey: ["contract", id], queryFn: () => fn({ data: { id } }) });

  const [msTitle, setMsTitle] = useState("");
  const [msAmount, setMsAmount] = useState(0);
  const [msDue, setMsDue] = useState("");
  const [openAdd, setOpenAdd] = useState(false);

  function refresh() { qc.invalidateQueries({ queryKey: ["contract", id] }); }

  if (!c) return <div className="p-10 text-center text-muted-foreground">{t("common.loading")}</div>;
  const isClient = user?.id === c.client_id;
  const isFreelancer = user?.id === c.freelancer_id;
  const other = isClient ? c.freelancer : c.client;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-1 text-sm text-muted-foreground">{t("contract.title")}</div>
      <h1 className="font-display text-3xl font-bold">With {other?.display_name}</h1>
      <div className="mt-2 text-sm text-muted-foreground">{c.currency} {c.total_amount} · {c.status}</div>

      <div className="mt-8 flex items-center justify-between">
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
                    <Button size="sm" onClick={async () => { try { await fundFn({ data: { milestone_id: m.id } }); toast.success("Funded"); refresh(); } catch (e: any) { toast.error(e.message); } }}>
                      <Coins className="me-1 h-3.5 w-3.5" /> {t("contract.fund")} ({c.currency} {pays})
                    </Button>
                  )}
                  {isFreelancer && m.status === "funded" && (
                    <Button size="sm" onClick={async () => { await submitFn({ data: { milestone_id: m.id } }); refresh(); }}>
                      <Upload className="me-1 h-3.5 w-3.5" /> {t("contract.submit")}
                    </Button>
                  )}
                  {isClient && m.status === "submitted" && (
                    <Button size="sm" onClick={async () => { await approveFn({ data: { milestone_id: m.id } }); toast.success("Released"); refresh(); }}>
                      <CheckCircle2 className="me-1 h-3.5 w-3.5" /> {t("contract.approve")}
                    </Button>
                  )}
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
              <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                <div>{t("contract.youPay")}: <span className="font-semibold text-foreground">{c.currency} {pays}</span></div>
                <div>{t("contract.youReceive")}: <span className="font-semibold text-foreground">{c.currency} {receives}</span></div>
              </div>
            </Card>
          );
        })}
        {!c.milestones.length && <Card className="p-8 text-center text-muted-foreground">No milestones yet.</Card>}
      </div>
    </div>
  );
}
