import { useUi } from "@/i18n/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { format } from "@/i18n/dates";
import { toast } from "sonner";
import {
  ArrowDownLeft, ArrowUpRight, Banknote, CreditCard, Landmark, Smartphone, Wallet as WalletIcon,
  Globe, Star, Trash2, Plus, Clock, CheckCircle2, XCircle, Loader2, Receipt, Lock, Send, Search, Download,
} from "lucide-react";
import { getMyWallet } from "@/lib/contracts.functions";
import { getMyProfile } from "@/lib/marketplace.functions";
import {
  listMyPayoutMethods, addPayoutMethod, setDefaultPayoutMethod, deletePayoutMethod,
  listMyWithdrawals, requestWithdrawal, getWithdrawalFeeRates,
} from "@/lib/payouts.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { createPaymentIntention } from "@/lib/payments-backend";
import { AddFundsDisclosure } from "@/components/wallet/AddFundsDisclosure";
import { VerificationModal } from "@/components/profile/verification-modal";
import { WITHDRAWAL_MIN_USD, WITHDRAWAL_MAX_USD } from "@/lib/finance.constants";

export const Route = createFileRoute("/_authenticated/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet & Payments — Trine" },
      { name: "description", content: "Your Trine balance, saved payout methods, withdrawals and full payment history." },
      { property: "og:title", content: "Wallet & Payments — Trine" },
      { property: "og:description", content: "Manage balance, payout methods and payment history on Trine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WalletPage,
});

type MethodType = "vodafone_cash" | "instapay" | "we_pay" | "fawry" | "bank_account" | "card" | "paypal" | "payoneer";

const METHOD_META: Record<MethodType, { label: string; group: string; icon: typeof Smartphone; field: string; placeholder: string }> = {
  vodafone_cash: { label: "withdraw.methods.vodafone_cash", group: "withdraw.groups.mobileWallet", icon: Smartphone, field: "withdraw.fields.phoneNumber", placeholder: "withdraw.placeholders.mobile" },
  instapay: { label: "withdraw.methods.instapay", group: "withdraw.groups.mobileWallet", icon: Smartphone, field: "withdraw.fields.instapayId", placeholder: "withdraw.placeholders.instapay" },
  we_pay: { label: "withdraw.methods.we_pay", group: "withdraw.groups.mobileWallet", icon: Smartphone, field: "withdraw.fields.phoneNumber", placeholder: "withdraw.placeholders.mobile" },
  fawry: { label: "withdraw.methods.fawry", group: "withdraw.groups.mobileWallet", icon: Smartphone, field: "withdraw.fields.phoneNumber", placeholder: "withdraw.placeholders.mobile" },
  bank_account: { label: "withdraw.methods.bank_account", group: "withdraw.groups.bank", icon: Landmark, field: "withdraw.fields.bankAccount", placeholder: "withdraw.placeholders.bankAccount" },
  card: { label: "withdraw.methods.card", group: "withdraw.groups.card", icon: CreditCard, field: "withdraw.fields.cardNumber", placeholder: "" },
  paypal: { label: "withdraw.methods.paypal", group: "withdraw.groups.international", icon: Globe, field: "withdraw.fields.paypalEmail", placeholder: "withdraw.placeholders.paypal" },
  payoneer: { label: "withdraw.methods.payoneer", group: "withdraw.groups.international", icon: Globe, field: "withdraw.fields.payoneerId", placeholder: "withdraw.placeholders.payoneer" },
};
const METHOD_ORDER = (Object.keys(METHOD_META) as MethodType[]).filter((type) => type !== "card" && type !== "paypal");

function mask(type: string, v: string | null) {
  if (!v) return "";
  if (type === "card") return `•••• •••• •••• ${v.slice(-4)}`;
  if (type === "bank_account") return `${v.slice(0, 4)} •••• ${v.slice(-4)}`;
  if (/^01\d{9}$/.test(v)) return `${v.slice(0, 3)}•••••${v.slice(-3)}`;
  return v;
}

const money = (c: string, n: number) => `${c} ${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUS_STYLE: Record<string, { icon: typeof Clock; cls: string; label: string }> = {
  pending: { icon: Clock, cls: "text-muted-foreground", label: "withdraw.status.pending" },
  processing: { icon: Loader2, cls: "text-primary", label: "withdraw.status.processing" },
  completed: { icon: CheckCircle2, cls: "text-primary", label: "withdraw.status.completed" },
  rejected: { icon: XCircle, cls: "text-destructive", label: "withdraw.status.rejected" },
};
const INCOMING = new Set(["deposit", "escrow_release", "escrow_refund"]);

function WalletPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const walletFn = useServerFn(getMyWallet);
  const profileFn = useServerFn(getMyProfile);
  const { data: myProfile } = useQuery({ queryKey: ["me"], queryFn: () => profileFn(), enabled: !!user });
  const identityVerified = myProfile?.profile?.id_verified === true;
  const methodsFn = useServerFn(listMyPayoutMethods);
  const withdrawalsFn = useServerFn(listMyWithdrawals);
  const feesFn = useServerFn(getWithdrawalFeeRates);
  const setDefaultFn = useServerFn(setDefaultPayoutMethod);
  const delMethodFn = useServerFn(deletePayoutMethod);

  const { data: wallet, isLoading: walletLoading, isError: walletError, refetch: refetchWallet } = useQuery({ queryKey: ["my-wallet"], queryFn: () => walletFn() });
  const { data: methods, isLoading: methodsLoading, isError: methodsError, refetch: refetchMethods } = useQuery({ queryKey: ["payout-methods"], queryFn: () => methodsFn() });
  const { data: withdrawals, isLoading: withdrawalsLoading, isError: withdrawalsError, refetch: refetchWithdrawals } = useQuery({ queryKey: ["my-withdrawals"], queryFn: () => withdrawalsFn() });
  const { data: fees } = useQuery({ queryKey: ["withdraw-fees"], queryFn: () => feesFn(), staleTime: Infinity });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["my-wallet"] });
    qc.invalidateQueries({ queryKey: ["payout-methods"] });
    qc.invalidateQueries({ queryKey: ["my-withdrawals"] });
  };

  const wallets = (wallet?.wallets ?? []) as Array<{ currency: string; available: number; in_escrow: number }>;
  const txs = (wallet?.transactions ?? []) as any[];
  const wds = (withdrawals ?? []) as any[];

  const lastDeposit = txs.find((x) => x.kind === "deposit");
  const lastWithdrawal = wds[0];
  const pendingOut = wds.filter((w) => w.status === "pending" || w.status === "processing")
    .reduce((s, w) => s + Number(w.amount), 0);

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="relative flex flex-col gap-6 overflow-hidden rounded-[2rem] border border-primary/15 bg-gradient-to-br from-card via-card to-accent/70 p-6 shadow-soft sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary/75">{t("wallet.paymentsLabel")}</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">{t("wallet.title")}</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">{t("wallet.subtitle")}</p>
        </div>
        <div className="mt-6 grid w-full grid-cols-2 items-stretch gap-2 sm:mt-0 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <div className="col-span-2 min-w-0 sm:col-span-1 sm:w-64">
          <AddFundsDisclosure
            initialBalance={wallets.find((w) => w.currency === "USD")?.available ?? 0}
            currency="USD"
            presets={[10, 25, 50, 100]}
            onConfirm={async (amount) => {
              if (!user) throw new Error("You must be signed in to add funds");
              try {
                const { checkoutUrl } = await createPaymentIntention({
                  amountUsd: amount, billingData: { email: user.email ?? "" },
                });
                window.location.href = checkoutUrl;
              } catch (error) {
                const message = error instanceof Error ? error.message : "";
                if (message.includes("Complete your first name, last name and a valid phone number")) {
                  throw new Error(ui("Complete your first name, last name and a valid phone number in your TRINE profile before starting a payment."));
                }
                if (message.includes("You already have a pending top-up")) {
                  throw new Error(ui("You already have a pending top-up. Complete it or contact support before starting another."));
                }
                throw error;
              }
            }}
          />
          </div>
          <Button className="min-h-11 w-full sm:w-auto" onClick={() => setWithdrawOpen(true)} disabled={!identityVerified || !wallets.some((w) => w.currency === "USD") || !methods?.some((m: any) => m.method_type !== "card" && m.method_type !== "paypal" && m.account_identifier)}>
            <ArrowUpRight className="h-4 w-4" /> {t("withdraw.cta")}
          </Button>
          <Button className="min-h-11 w-full sm:w-auto" variant="outline" onClick={() => setSendOpen(true)}><Send className="h-4 w-4" /> {ui("Send")}</Button>
        </div>
      </div>

      {!identityVerified && (
        <Card role="status" className="mt-6 flex flex-wrap items-center justify-between gap-3 border-primary/20 bg-primary/5 p-4">
          <div className="min-w-0"><p className="text-sm text-foreground">{t("withdraw.verifiedRequired")}</p></div>
          <VerificationModal verified={false} status={myProfile?.profile?.verification} />
        </Card>
      )}

      {walletError && (
        <Card role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm text-destructive">{ui("Your wallet could not be loaded. Please try again.")}</p>
          <Button size="sm" variant="outline" onClick={() => void refetchWallet()}>{ui("Try again")}</Button>
        </Card>
      )}

      {/* Balance cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {walletLoading ? (
          <Card className="p-5 sm:col-span-1" aria-label={ui("Loading wallet balance")}>
            <div className="h-3 w-28 animate-pulse rounded bg-muted" />
            <div className="mt-3 h-9 w-36 animate-pulse rounded bg-muted" />
            <div className="mt-3 h-3 w-40 animate-pulse rounded bg-muted" />
          </Card>
        ) : wallets.length ? wallets.map((w) => (
          <Card key={w.currency} className="group relative overflow-hidden rounded-2xl border-border/70 bg-card p-6 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-elevated sm:col-span-1">
            <WalletIcon className="absolute -end-3 -top-3 h-20 w-20 text-primary/10" />
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{t("wallet.availableLabel", { currency: w.currency })}</div>
            <div className="mt-1 font-display text-3xl font-bold">{Number(w.available).toFixed(2)}</div>
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> {t("wallet.inEscrowLabel", { amount: Number(w.in_escrow).toFixed(2) })}
            </div>
          </Card>
        )) : (
          <Card className="p-5 text-sm text-muted-foreground">{t("wallet.empty")}</Card>
        )}
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{t("wallet.lastFundsAdded")}</div>
          {lastDeposit ? (
            <>
              <div className="mt-1 font-display text-xl font-semibold">{money(lastDeposit.currency, lastDeposit.amount)}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {format(new Date(lastDeposit.created_at), "d MMM yyyy, HH:mm")}
                {lastDeposit.payment_method && ` · ${METHOD_META[lastDeposit.payment_method as MethodType] ? t(METHOD_META[lastDeposit.payment_method as MethodType].label) : lastDeposit.payment_method}`}
              </div>
            </>
          ) : <div className="mt-1 text-sm text-muted-foreground">{t("wallet.noDeposits")}</div>}
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{t("wallet.lastWithdrawal")}</div>
          {lastWithdrawal ? (
            <>
              <div className="mt-1 font-display text-xl font-semibold">{money(lastWithdrawal.currency, lastWithdrawal.amount)}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {format(new Date(lastWithdrawal.requested_at), "d MMM yyyy")} · {t(METHOD_META[lastWithdrawal.method_type as MethodType]?.label ?? "withdraw.methods.bank_account")}
              </div>
              {pendingOut > 0 && <div className="mt-1 text-xs text-primary">{t("wallet.onTheWay", { amount: pendingOut.toFixed(2) })}</div>}
            </>
          ) : <div className="mt-1 text-sm text-muted-foreground">{t("wallet.noWithdrawals")}</div>}
        </Card>
      </div>

      <Tabs defaultValue="history" className="mt-10 rounded-3xl border border-border/60 bg-card/60 p-3 shadow-soft sm:p-5">
        <TabsList className="grid h-auto w-full grid-cols-3 rounded-xl bg-muted/70 p-1">
          <TabsTrigger className="rounded-lg py-2.5 text-xs sm:text-sm" value="history">{t("wallet.paymentHistory")}</TabsTrigger>
          <TabsTrigger className="rounded-lg py-2.5 text-xs sm:text-sm" value="withdrawals">{ui("Withdrawals")}</TabsTrigger>
          <TabsTrigger className="rounded-lg py-2.5 text-xs sm:text-sm" value="methods">{t("withdraw.payoutMethods")}</TabsTrigger>
        </TabsList>

        <TabsContent value="history" className="mt-4">
          <HistoryList txs={txs} />
        </TabsContent>

        <TabsContent value="withdrawals" className="mt-5 space-y-3">
          {withdrawalsError ? (
            <Card role="alert" className="flex flex-wrap items-center justify-between gap-3 border-destructive/30 p-4">
              <span className="text-sm text-destructive">{ui("Withdrawal history could not be loaded.")}</span>
              <Button size="sm" variant="outline" onClick={() => void refetchWithdrawals()}>{ui("Try again")}</Button>
            </Card>
          ) : withdrawalsLoading ? (
            <Card className="p-6 text-sm text-muted-foreground">{t("common.loading")}</Card>
          ) : wds.map((w) => {
            const st = STATUS_STYLE[w.status] ?? STATUS_STYLE.pending;
            const Meta = METHOD_META[w.method_type as MethodType];
            const Icon = Meta?.icon ?? Banknote;
            const StIcon = st.icon;
            return (
              <Card key={w.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="rounded-lg bg-secondary p-2"><Icon className="h-4 w-4 text-primary" /></div>
                    <div className="min-w-0">
                      <div className="font-semibold">{money(w.currency, w.amount)}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {t("withdraw.sendTo")} {Meta ? t(Meta.label) : w.method_type} · {mask(w.method_type, w.account_identifier)}
                        {w.holder_name && ` · ${w.holder_name}`}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {t("withdraw.requestedAt", { date: format(new Date(w.requested_at), "d MMM yyyy, HH:mm") })}
                        {w.processed_at && ` · ${t("withdraw.updatedAt", { date: format(new Date(w.processed_at), "d MMM yyyy") })}`}
                        {w.reference && ` · ${t("withdraw.ref", { reference: w.reference })}`}
                      </div>
                      {Number(w.fee_amount) > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {t("withdraw.feeAmount", { amount: Number(w.fee_amount).toFixed(2) })} · {t("withdraw.youReceiveAmount", { amount: (Number(w.amount) - Number(w.fee_amount)).toFixed(2) })}
                        </div>
                      )}
                      {w.admin_note && <div className="mt-1 text-xs italic text-muted-foreground">“{w.admin_note}”</div>}
                    </div>
                  </div>
                  <div className={`flex items-center gap-1 text-xs font-medium ${st.cls}`}>
                    <StIcon className={`h-3.5 w-3.5 ${w.status === "processing" ? "animate-spin" : ""}`} /> {t(st.label)}
                  </div>
                </div>
                <StatusTrack status={w.status} />
              </Card>
            );
          })}
          {!withdrawalsError && !withdrawalsLoading && !wds.length && <Card className="p-6 text-sm text-muted-foreground">{t("withdraw.noHistory")}</Card>}
        </TabsContent>

        <TabsContent value="methods" className="mt-4">
          {methodsError && (
            <Card role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 border-destructive/30 p-4">
              <span className="text-sm text-destructive">{ui("Payout methods could not be loaded.")}</span>
              <Button size="sm" variant="outline" onClick={() => void refetchMethods()}>{ui("Try again")}</Button>
            </Card>
          )}
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{t("withdraw.whereFundsGo")}</p>
            <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> {t("withdraw.addMethodButton")}</Button>
          </div>
          {methodsLoading ? (
            <Card className="p-6 text-sm text-muted-foreground">{t("common.loading")}</Card>
          ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(methods ?? []).map((m: any) => {
              const Meta = METHOD_META[m.method_type as MethodType];
              const Icon = Meta?.icon ?? Banknote;
              return (
                <Card key={m.id} className="flex flex-col justify-between gap-4 rounded-2xl border-border/70 bg-background/80 p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-soft">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-secondary p-2"><Icon className="h-5 w-5 text-primary" /></div>
                      <div>
                        <div className="text-sm font-semibold">{m.nickname || (Meta ? t(Meta.label) : "")}</div>
                        <div className="text-xs text-muted-foreground">
                          {m.method_type === "card" ? `${m.card_brand ?? t("withdraw.methods.card")} ·•••• ${m.card_last4 ?? "----"}` : Meta ? t(Meta.group) : ""}
                          {m.bank_name && ` · ${m.bank_name}`}
                        </div>
                      </div>
                    </div>
                    {m.is_default && <Badge variant="outline" className="gap-1"><Star className="h-3 w-3" /> {t("withdraw.defaultLabel")}</Badge>}
                  </div>
                  <div>
                    <div className="font-mono text-sm tracking-wide">
                      {m.method_type === "card" ? `•••• ${m.card_last4 ?? "----"}` : mask(m.method_type, m.account_identifier)}
                    </div>
                    {m.holder_name && <div className="text-xs text-muted-foreground">{m.holder_name}</div>}
                  </div>
                  <div className="flex gap-2">
                    {!m.is_default && (
                      <Button size="sm" variant="ghost" onClick={async () => { await setDefaultFn({ data: { id: m.id } }); invalidate(); }}>
                        {t("withdraw.setDefaultButton")}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="text-destructive"
                      onClick={async () => {
                        if (!confirm(t("withdraw.removeConfirm"))) return;
                        await delMethodFn({ data: { id: m.id } }); invalidate(); toast.success(t("withdraw.removed"));
                      }}>
                      <Trash2 className="h-4 w-4" /> {t("withdraw.removeButton")}
                    </Button>
                  </div>
                </Card>
              );
            })}
            {!methodsError && !methods?.length && (
              <Card className="p-6 text-sm text-muted-foreground sm:col-span-2">
                {t("withdraw.noMethodsHint")}
              </Card>
            )}
          </div>
          )}
        </TabsContent>
      </Tabs>


      <Dialog open={sendOpen} onOpenChange={setSendOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{ui("Send money")}</DialogTitle>
            <DialogDescription>{ui("Send funds to another Trine user.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="send-recipient">{ui("Recipient")}</Label>
              <Input id="send-recipient" placeholder={ui("Enter a Trine username or email")} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="send-amount">{t("withdraw.amount")}</Label>
              <Input id="send-amount" type="number" min="0.01" step="0.01" placeholder="0.00" disabled />
            </div>
            <div className="rounded-lg border border-dashed border-border bg-muted/40 p-3 text-sm text-muted-foreground">
              {ui("Peer-to-peer transfers are not enabled yet. This screen is ready for the transfer service, but no money will be moved.")}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSendOpen(false)}>{ui("Close")}</Button>
            <Button type="button" disabled>{ui("Send money")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AddMethodDialog open={addOpen} onOpenChange={setAddOpen} onDone={invalidate} />
      <WithdrawDialog open={withdrawOpen} onOpenChange={setWithdrawOpen} wallets={wallets}
        methods={(methods ?? []).filter((m: any) => m.method_type !== "card" && m.method_type !== "paypal" && m.account_identifier) as any[]} fees={fees ?? {}} onDone={invalidate} />
    </div>
  );
}

function StatusTrack({ status }: { status: string }) {
  const ui = useUi();
  const steps = ["pending", "processing", "completed"];
  const idx = status === "rejected" ? -1 : steps.indexOf(status);
  return (
    <div className="mt-3 flex items-center gap-1.5">
      {steps.map((s, i) => (
        <div key={s} className={`h-1 flex-1 rounded-full ${status === "rejected" ? "bg-destructive/40" : i <= idx ? "bg-primary" : "bg-muted"}`} />
      ))}
    </div>
  );
}

function HistoryList({ txs }: { txs: any[] }) {
  const ui = useUi();
  const { t } = useTranslation();
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return txs
      .filter((x) => filter === "all" || (filter === "in" ? INCOMING.has(x.kind) : !INCOMING.has(x.kind)))
      .filter((x) => {
        if (!query) return true;
        const searchable = [
          x.kind, x.currency, x.payment_method, x.reference, x.note, x.amount,
        ].filter(Boolean).join(" ").toLocaleLowerCase();
        return searchable.includes(query);
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [txs, filter, search]);

  const exportCsv = () => {
    const escapeCell = (value: unknown) => {
      const text = String(value ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = [
      ["Date", "Type", "Amount", "Currency", "Payment method", "Reference", "Note"],
      ...rows.map((tx) => [
        tx.created_at, tx.kind, tx.amount, tx.currency, tx.payment_method, tx.reference, tx.note,
      ]),
    ].map((line) => line.map(escapeCell).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `trine-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="mb-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(["all", "in", "out"] as const).map((f) => (
              <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
                {f === "all" ? t("wallet.all") : f === "in" ? t("wallet.moneyIn") : t("wallet.moneyOut")}
              </Button>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={exportCsv} disabled={!rows.length}>
            <Download className="h-4 w-4" /> {ui("Export CSV")}
          </Button>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={ui("Search transactions by type, amount, method or reference")}
            aria-label={ui("Search transactions")}
            className="ps-9"
          />
        </div>
        <p className="text-xs text-muted-foreground">{ui("Showing")} {rows.length} {ui("of")} {txs.length} {ui("transactions")}</p>
      </div>
      <Card className="divide-y divide-border">
        {rows.map((tx) => {
          const incoming = INCOMING.has(tx.kind);
          return (
            <div key={tx.id} className="flex items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className={`rounded-full p-2 ${incoming ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}>
                  {incoming ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{t(`wallet.kind.${tx.kind}`)}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {format(new Date(tx.created_at), "d MMM yyyy, HH:mm")}
                    {tx.payment_method && ` · ${METHOD_META[tx.payment_method as MethodType] ? t(METHOD_META[tx.payment_method as MethodType].label) : tx.payment_method}`}
                    {tx.reference && ` · ${tx.reference}`}
                    {!tx.reference && tx.note && ` · ${tx.note}`}
                  </div>
                </div>
              </div>
              <div className={`shrink-0 font-mono text-sm font-semibold ${incoming ? "text-primary" : ""}`}>
                {incoming ? "+" : "−"}{money(tx.currency, tx.amount)}
              </div>
            </div>
          );
        })}
        {!rows.length && (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Receipt className="h-4 w-4" /> {t("wallet.noMovements")}</div>
        )}
      </Card>
    </div>
  );
}

function AddMethodDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const addFn = useServerFn(addPayoutMethod);
  const [type, setType] = useState<MethodType>("vodafone_cash");
  const [ident, setIdent] = useState("");
  const [holder, setHolder] = useState("");
  const [bank, setBank] = useState("");
  const [nickname, setNickname] = useState("");
  const [country, setCountry] = useState("EG");
  const [isDefault, setIsDefault] = useState(false);
  const meta = METHOD_META[type];
  const needsHolder = type === "bank_account" || type === "card";
  const paypalBlocked = type === "paypal" && country.toUpperCase() === "EG";

  const reset = () => { setIdent(""); setHolder(""); setBank(""); setNickname(""); setIsDefault(false); };
  const mut = useMutation({
    mutationFn: () => addFn({ data: {
      method_type: type, account_identifier: ident, holder_name: holder || undefined, bank_name: bank || undefined,
      nickname: nickname || undefined, country: country || undefined, is_default: isDefault,
    } }),
    onSuccess: () => { toast.success(t("withdraw.methodAdded")); reset(); onOpenChange(false); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? ui("Couldn't save")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("withdraw.addMethod")}</DialogTitle>
          <DialogDescription>{t("withdraw.addMethodDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-4 gap-2">
          {METHOD_ORDER.map((m) => {
            const M = METHOD_META[m]; const Icon = M.icon;
            return (
              <button key={m} type="button" onClick={() => { setType(m); setIdent(""); }}
                className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-[11px] leading-tight transition ${type === m ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                <Icon className="h-4 w-4" /> {t(M.label)}
              </button>
            );
          })}
        </div>
        <div className="space-y-3">
          <div>
            <Label>{t(meta.field)}</Label>
            <Input className="mt-1.5 font-mono" value={ident} onChange={(e) => setIdent(e.target.value)} placeholder={t(meta.placeholder)}
              inputMode={type === "paypal" || type === "payoneer" ? "email" : type === "instapay" ? "text" : "numeric"} />
          </div>
          {needsHolder && (
            <div>
              <Label>{t(type === "card" ? "withdraw.cardholderName" : "withdraw.holderName")}</Label>
              <Input className="mt-1.5" value={holder} onChange={(e) => setHolder(e.target.value)} />
            </div>
          )}
          {type === "bank_account" && (
            <div>
              <Label>{t("withdraw.bankName")}</Label>
              <Input className="mt-1.5" value={bank} onChange={(e) => setBank(e.target.value)} placeholder={t("withdraw.bankNamePlaceholder")} />
            </div>
          )}
          {(type === "paypal" || type === "payoneer") && (
            <div>
              <Label>{t("withdraw.countryYouLive")}</Label>
              <Input className="mt-1.5 uppercase" maxLength={2} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="EG" />
              {paypalBlocked && (
                <p className="mt-1 text-xs text-destructive">{t("withdraw.paypalEgyptWarning")}</p>
              )}
            </div>
          )}
          <div>
            <Label>{t("withdraw.nickname")}</Label>
            <Input className="mt-1.5" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder={t("withdraw.nicknamePlaceholder")} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} /> {t("withdraw.useAsDefault")}
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("withdraw.cancel")}</Button>
          <Button disabled={mut.isPending || ident.trim().length < 3 || paypalBlocked || (needsHolder && !holder.trim())}
            onClick={() => mut.mutate()}>
            {mut.isPending ? t("withdraw.saving") : t("withdraw.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function WithdrawDialog({ open, onOpenChange, wallets, methods, fees, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; wallets: Array<{ currency: string; available: number }>;
  methods: any[]; fees: Record<string, number>; onDone: () => void;
}) {
  const ui = useUi();
  const { t } = useTranslation();
  const requestFn = useServerFn(requestWithdrawal);
  const [currency, setCurrency] = useState("USD");
  const [amount, setAmount] = useState("");
  const [methodId, setMethodId] = useState("");
  const withdrawalKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const cur = currency || "USD";
  const mid = methodId || methods.find((m) => m.is_default)?.id || methods[0]?.id || "";
  const w = wallets.find((x) => x.currency === cur);
  const method = methods.find((m) => m.id === mid);
  const amt = Number(amount) || 0;
  const fee = useMemo(() => Math.round(amt * (fees[method?.method_type] ?? 0.05) * 100) / 100, [amt, fees, method]);
  const tooMuch = !!w && amt > Number(w.available);
  const tooLittle = amt > 0 && amt < WITHDRAWAL_MIN_USD;
  const tooHigh = amt > WITHDRAWAL_MAX_USD;

  const mut = useMutation({
    mutationFn: () => {
      const fingerprint = JSON.stringify({ amount: amt, currency: cur, payout_method_id: mid });
      if (!withdrawalKey.current || withdrawalKey.current.fingerprint !== fingerprint) {
        const saved = sessionStorage.getItem("trine-withdrawal-idempotency");
        let savedRequest: { fingerprint?: string; key?: string } | null = null;
        try { savedRequest = saved ? JSON.parse(saved) : null; } catch { savedRequest = null; }
        const key = savedRequest?.fingerprint === fingerprint && savedRequest.key
          ? savedRequest.key
          : crypto.randomUUID();
        withdrawalKey.current = { fingerprint, key };
        sessionStorage.setItem("trine-withdrawal-idempotency", JSON.stringify(withdrawalKey.current));
      }
      return requestFn({ data: { amount: amt, currency: cur, payout_method_id: mid, idempotency_key: withdrawalKey.current.key } });
    },
    onSuccess: (r: any) => { withdrawalKey.current = null; sessionStorage.removeItem("trine-withdrawal-idempotency"); toast.success(`Withdrawal requested · Ref ${r.reference}`); setAmount(""); onOpenChange(false); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? ui("Couldn't request withdrawal")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("withdraw.title")}</DialogTitle>
          <DialogDescription>{t("withdraw.withdrawDialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("withdraw.currency")}</Label>
              <Select value={cur} onValueChange={setCurrency}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="USD">USD ($)</SelectItem></SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("withdraw.amount")}</Label>
              <Input type="number" min={WITHDRAWAL_MIN_USD} max={WITHDRAWAL_MAX_USD} step="0.01" className="mt-1.5" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <p className="mt-1.5 text-xs text-muted-foreground">{t("withdraw.amountRangeHint", { min: WITHDRAWAL_MIN_USD, max: WITHDRAWAL_MAX_USD })}</p>
            </div>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">{t("withdraw.limitsHint", { min: WITHDRAWAL_MIN_USD, max: WITHDRAWAL_MAX_USD })}</p>
          {!w && <p className="text-xs text-destructive">{t("withdraw.usdOnly")}</p>}
          {w && (
            <button type="button" className="text-xs text-primary underline-offset-2 hover:underline" onClick={() => setAmount(String(Math.min(Number(w.available), WITHDRAWAL_MAX_USD).toFixed(2)))}>
              {t("withdraw.withdrawAll", { amount: money(w.currency, Math.min(Number(w.available), WITHDRAWAL_MAX_USD)) })}
            </button>
          )}
          <div>
            <Label>{t("withdraw.sendTo")}</Label>
            <Select value={mid} onValueChange={setMethodId}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                {methods.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.nickname || t(METHOD_META[m.method_type as MethodType]?.label ?? "withdraw.methods.bank_account")} · {mask(m.method_type, m.account_identifier)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {amt > 0 && (
            <Card className="space-y-1 bg-secondary/40 p-3 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">{t("withdraw.amount")}</span><span>{amt.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">{t("withdraw.transferFee")}</span><span>−{fee.toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-border pt-1 font-semibold"><span>{t("withdraw.youReceive")}</span><span>{money(cur, amt - fee)}</span></div>
            </Card>
          )}
          {tooLittle && <p className="text-xs text-destructive">{t("withdraw.belowMinimum", { min: WITHDRAWAL_MIN_USD })}</p>}
          {tooHigh && <p className="text-xs text-destructive">{t("withdraw.aboveMaximum", { max: WITHDRAWAL_MAX_USD })}</p>}
          {tooMuch && <p className="text-xs text-destructive">{t("withdraw.moreThanAvailable")}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("withdraw.cancel")}</Button>
          <Button disabled={mut.isPending || !w || amt < WITHDRAWAL_MIN_USD || amt > WITHDRAWAL_MAX_USD || !mid || tooMuch} onClick={() => mut.mutate()}>
            {mut.isPending ? t("withdraw.confirming") : t("withdraw.confirmWithdrawal")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
