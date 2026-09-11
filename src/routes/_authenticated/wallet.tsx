import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { getMyWallet } from "@/lib/contracts.functions";
import {
  listMyPayoutMethods, addPayoutMethod, setDefaultPayoutMethod, deletePayoutMethod,
  listMyWithdrawals, requestWithdrawal,
} from "@/lib/payouts.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { createPaymentIntention } from "@/lib/payments-backend";

export const Route = createFileRoute("/_authenticated/wallet")({
  component: WalletPage,
});

const METHOD_TYPES = ["vodafone_cash", "instapay", "we_pay", "fawry"] as const;
type MethodType = (typeof METHOD_TYPES)[number];

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  pending: "secondary",
  processing: "default",
  completed: "outline",
  rejected: "destructive",
};

function WalletPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const walletFn = useServerFn(getMyWallet);
  const methodsFn = useServerFn(listMyPayoutMethods);
  const withdrawalsFn = useServerFn(listMyWithdrawals);
  const addMethodFn = useServerFn(addPayoutMethod);
  const setDefaultFn = useServerFn(setDefaultPayoutMethod);
  const delMethodFn = useServerFn(deletePayoutMethod);
  const requestFn = useServerFn(requestWithdrawal);

  const { data: wallet } = useQuery({ queryKey: ["my-wallet"], queryFn: () => walletFn() });
  const { data: methods } = useQuery({ queryKey: ["payout-methods"], queryFn: () => methodsFn() });
  const { data: withdrawals } = useQuery({ queryKey: ["my-withdrawals"], queryFn: () => withdrawalsFn() });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["my-wallet"] });
    qc.invalidateQueries({ queryKey: ["payout-methods"] });
    qc.invalidateQueries({ queryKey: ["my-withdrawals"] });
  };

  // Withdraw dialog
  const [wOpen, setWOpen] = useState(false);
  const [wCurrency, setWCurrency] = useState<string>("");
  const [wAmount, setWAmount] = useState("");
  const [wMethodId, setWMethodId] = useState("");
  const [dOpen, setDOpen] = useState(false);
  const [dAmount, setDAmount] = useState("");
  const currencies = useMemo(() => (wallet?.wallets ?? []).map((w) => w.currency), [wallet]);
  const selectedWallet = wallet?.wallets?.find((w) => w.currency === wCurrency);

  const depositMut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("You must be signed in to add funds");
      return createPaymentIntention({
        clientOrderId: user.id,
        amountUsd: Number(dAmount),
        billingData: { email: user.email ?? "" },
      });
    },
    onSuccess: (payment) => {
      setDOpen(false);
      setDAmount("");
      window.location.assign(payment.checkoutUrl);
    },
    onError: (e: any) => toast.error(e?.message ?? "Unable to start payment"),
  });

  const withdrawMut = useMutation({
    mutationFn: async () => requestFn({ data: { amount: Number(wAmount), currency: wCurrency, payout_method_id: wMethodId } }),
    onSuccess: () => { toast.success(t("withdraw.submitted")); setWOpen(false); setWAmount(""); invalidate(); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });

  // Add payout method dialog
  const [mOpen, setMOpen] = useState(false);
  const [mType, setMType] = useState<MethodType>("vodafone_cash");
  const [mIdent, setMIdent] = useState("");
  const [mDefault, setMDefault] = useState(false);
  const addMut = useMutation({
    mutationFn: async () => addMethodFn({ data: { method_type: mType, account_identifier: mIdent, is_default: mDefault } }),
    onSuccess: () => { toast.success(t("withdraw.methodAdded")); setMOpen(false); setMIdent(""); setMDefault(false); invalidate(); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });

  const identifierLabel = (m: MethodType) => m === "instapay" ? t("withdraw.ipaOrPhone") : t("withdraw.phoneNumber");

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">{t("wallet.title")}</h1>
        <div className="flex items-center gap-2">
          <Dialog open={dOpen} onOpenChange={setDOpen}>
            <DialogTrigger asChild>
              <Button className="shadow-soft">Add funds</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add funds</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">Choose how much you want to add to your wallet.</p>
                <div>
                  <Label htmlFor="deposit-amount">Amount (USD)</Label>
                  <Input
                    id="deposit-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    className="mt-1.5"
                    value={dAmount}
                    onChange={(e) => setDAmount(e.target.value)}
                    placeholder="100.00"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDOpen(false)}>Cancel</Button>
                <Button
                  disabled={depositMut.isPending || !dAmount || Number(dAmount) <= 0}
                  onClick={() => depositMut.mutate()}
                >
                  {depositMut.isPending ? "Starting..." : "Continue to payment"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={wOpen} onOpenChange={setWOpen}>
            <DialogTrigger asChild>
              <Button disabled={!currencies.length || !methods?.length} variant="outline" className="shadow-soft">{t("withdraw.cta")}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{t("withdraw.title")}</DialogTitle></DialogHeader>
              <div className="space-y-4">
              <div>
                <Label>{t("jobs.fieldCurrency")}</Label>
                <Select value={wCurrency} onValueChange={setWCurrency}>
                  <SelectTrigger className="mt-1.5"><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    {currencies.map((c: string) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
                {selectedWallet && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("wallet.available")}: {selectedWallet.currency} {Number(selectedWallet.available).toFixed(2)}
                  </p>
                )}
              </div>
              <div>
                <Label>{t("withdraw.amount")}</Label>
                <Input type="number" min="1" step="0.01" className="mt-1.5" value={wAmount} onChange={(e) => setWAmount(e.target.value)} />
              </div>
              <div>
                <Label>{t("withdraw.method")}</Label>
                <Select value={wMethodId} onValueChange={setWMethodId}>
                  <SelectTrigger className="mt-1.5"><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    {(methods ?? []).map((m: any) => (
                      <SelectItem key={m.id} value={m.id}>
                        {t(`withdraw.methods.${m.method_type}`)} · {m.account_identifier}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs text-muted-foreground">{t("withdraw.processingTime")}</p>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setWOpen(false)}>{t("common.cancel")}</Button>
                <Button
                  disabled={withdrawMut.isPending || !wAmount || !wCurrency || !wMethodId ||
                    !selectedWallet || Number(wAmount) > Number(selectedWallet.available)}
                  onClick={() => withdrawMut.mutate()}
                >
                  {withdrawMut.isPending ? t("common.loading") : t("withdraw.confirm")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {(wallet?.wallets ?? []).map((w: any) => (
          <Card key={`${w.user_id}-${w.currency}`} className="p-5">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{w.currency}</div>
            <div className="mt-1 font-display text-3xl font-bold">{Number(w.available).toFixed(2)}</div>
            <div className="mt-1 text-xs text-muted-foreground">{t("wallet.inEscrow")}: {Number(w.in_escrow).toFixed(2)}</div>
          </Card>
        ))}
        {!wallet?.wallets?.length && <Card className="p-6 text-muted-foreground sm:col-span-2">{t("wallet.empty")}</Card>}
      </div>

      {/* Payout methods */}
      <div className="mt-10 flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold">{t("withdraw.payoutMethods")}</h2>
        <Dialog open={mOpen} onOpenChange={setMOpen}>
          <DialogTrigger asChild><Button variant="outline" size="sm">{t("withdraw.addMethod")}</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t("withdraw.addMethod")}</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>{t("withdraw.method")}</Label>
                <Select value={mType} onValueChange={(v) => setMType(v as MethodType)}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {METHOD_TYPES.map((m) => <SelectItem key={m} value={m}>{t(`withdraw.methods.${m}`)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{identifierLabel(mType)}</Label>
                <Input className="mt-1.5" value={mIdent} onChange={(e) => setMIdent(e.target.value)}
                  placeholder={mType === "instapay" ? "user@instapay or 01xxxxxxxxx" : "01xxxxxxxxx"} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={mDefault} onChange={(e) => setMDefault(e.target.checked)} />
                {t("withdraw.setDefault")}
              </label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setMOpen(false)}>{t("common.cancel")}</Button>
              <Button disabled={addMut.isPending || mIdent.trim().length < 3} onClick={() => addMut.mutate()}>
                {addMut.isPending ? t("common.loading") : t("withdraw.save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <div className="mt-3 space-y-2">
        {(methods ?? []).map((m: any) => (
          <Card key={m.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {t(`withdraw.methods.${m.method_type}`)}
                {m.is_default && <Badge variant="outline">{t("withdraw.default")}</Badge>}
              </div>
              <div className="truncate text-xs text-muted-foreground">{m.account_identifier}</div>
            </div>
            <div className="flex items-center gap-2">
              {!m.is_default && (
                <Button size="sm" variant="ghost" onClick={async () => { await setDefaultFn({ data: { id: m.id } }); invalidate(); }}>
                  {t("withdraw.makeDefault")}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={async () => { await delMethodFn({ data: { id: m.id } }); invalidate(); }}>
                {t("withdraw.remove")}
              </Button>
            </div>
          </Card>
        ))}
        {!methods?.length && <Card className="p-6 text-muted-foreground">{t("withdraw.noMethods")}</Card>}
      </div>

      {/* Withdrawal history */}
      <h2 className="mt-10 mb-3 font-display text-xl font-semibold">{t("withdraw.history")}</h2>
      <div className="space-y-2">
        {(withdrawals ?? []).map((w: any) => (
          <Card key={w.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {w.currency} {Number(w.amount).toFixed(2)}
                <Badge variant={STATUS_VARIANT[w.status] ?? "secondary"}>{t(`withdraw.status.${w.status}`)}</Badge>
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {t(`withdraw.methods.${w.method_type}`)} · {w.account_identifier} · {formatDistanceToNowStrict(new Date(w.requested_at))} ago
              </div>
              {w.admin_note && <div className="mt-1 text-xs text-muted-foreground">{w.admin_note}</div>}
            </div>
          </Card>
        ))}
        {!withdrawals?.length && <Card className="p-6 text-muted-foreground">{t("withdraw.noHistory")}</Card>}
      </div>

      {/* Transactions */}
      <h2 className="mt-10 mb-3 font-display text-xl font-semibold">{t("wallet.transactions")}</h2>
      <div className="space-y-2">
        {(wallet?.transactions ?? []).map((tx: any) => (
          <Card key={tx.id} className="flex items-center justify-between p-4">
            <div>
              <div className="text-sm font-semibold">{t(`wallet.kind.${tx.kind}`)}</div>
              <div className="text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(tx.created_at))} ago</div>
            </div>
            <div className="font-mono font-semibold">{tx.currency} {Number(tx.amount).toFixed(2)}</div>
          </Card>
        ))}
        {!wallet?.transactions?.length && <Card className="p-6 text-muted-foreground">{t("wallet.empty")}</Card>}
      </div>
    </div>
  );
}
