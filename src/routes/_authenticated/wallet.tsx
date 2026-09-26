import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  ArrowDownLeft, ArrowUpRight, Banknote, CreditCard, Landmark, Smartphone, Wallet as WalletIcon,
  Globe, Star, Trash2, Plus, Clock, CheckCircle2, XCircle, Loader2, Receipt, Lock,
} from "lucide-react";
import { getMyWallet } from "@/lib/contracts.functions";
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
  vodafone_cash: { label: "Vodafone Cash", group: "Mobile wallet", icon: Smartphone, field: "Mobile number", placeholder: "01xxxxxxxxx" },
  instapay: { label: "InstaPay", group: "Mobile wallet", icon: Smartphone, field: "Mobile number or IPA", placeholder: "name@instapay or 01xxxxxxxxx" },
  we_pay: { label: "WE Pay", group: "Mobile wallet", icon: Smartphone, field: "Mobile number", placeholder: "01xxxxxxxxx" },
  fawry: { label: "Fawry", group: "Mobile wallet", icon: Smartphone, field: "Mobile number", placeholder: "01xxxxxxxxx" },
  bank_account: { label: "Bank account", group: "Bank", icon: Landmark, field: "IBAN or account number", placeholder: "EG38 0019 0005 0000 0000 2631 8000 2" },
  card: { label: "Visa / Mastercard", group: "Card", icon: CreditCard, field: "Card number", placeholder: "4242 4242 4242 4242" },
  paypal: { label: "PayPal", group: "International", icon: Globe, field: "PayPal email", placeholder: "you@example.com" },
  payoneer: { label: "Payoneer", group: "International", icon: Globe, field: "Payoneer email or customer ID", placeholder: "you@example.com" },
};
const METHOD_ORDER = Object.keys(METHOD_META) as MethodType[];

function mask(type: string, v: string) {
  if (!v) return "";
  if (type === "card") return `•••• •••• •••• ${v.slice(-4)}`;
  if (type === "bank_account") return `${v.slice(0, 4)} •••• ${v.slice(-4)}`;
  if (/^01\d{9}$/.test(v)) return `${v.slice(0, 3)}•••••${v.slice(-3)}`;
  return v;
}

const money = (c: string, n: number) => `${c} ${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUS_STYLE: Record<string, { icon: typeof Clock; cls: string; label: string }> = {
  pending: { icon: Clock, cls: "text-muted-foreground", label: "Pending review" },
  processing: { icon: Loader2, cls: "text-primary", label: "Processing" },
  completed: { icon: CheckCircle2, cls: "text-primary", label: "Paid out" },
  rejected: { icon: XCircle, cls: "text-destructive", label: "Rejected — refunded" },
};

const KIND_LABEL: Record<string, string> = {
  deposit: "Funds added", payout: "Withdrawal", escrow_fund: "Escrow funded", escrow_release: "Milestone payment received",
  escrow_refund: "Escrow refund", commission_client: "Service fee", commission_freelancer: "Trine commission",
};
const INCOMING = new Set(["deposit", "escrow_release", "escrow_refund"]);

function WalletPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const walletFn = useServerFn(getMyWallet);
  const methodsFn = useServerFn(listMyPayoutMethods);
  const withdrawalsFn = useServerFn(listMyWithdrawals);
  const feesFn = useServerFn(getWithdrawalFeeRates);
  const setDefaultFn = useServerFn(setDefaultPayoutMethod);
  const delMethodFn = useServerFn(deletePayoutMethod);

  const { data: wallet } = useQuery({ queryKey: ["my-wallet"], queryFn: () => walletFn() });
  const { data: methods } = useQuery({ queryKey: ["payout-methods"], queryFn: () => methodsFn() });
  const { data: withdrawals } = useQuery({ queryKey: ["my-withdrawals"], queryFn: () => withdrawalsFn() });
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

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-primary">Trine payments</p>
          <h1 className="mt-1 font-display text-3xl font-bold">{t("wallet.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Balance, payout accounts and every movement of your money in one place.</p>
        </div>
        <div className="flex items-center gap-2">
          <AddFundsDisclosure
            initialBalance={wallets[0]?.available ?? 0}
            currency={wallets[0]?.currency ?? "EGP"}
            presets={[10, 25, 50, 100]}
            onConfirm={async (amount) => {
              if (!user) throw new Error("You must be signed in to add funds");
              try {
                const { checkoutUrl } = await createPaymentIntention({
                  clientOrderId: user.id, amountUsd: amount, billingData: { email: user.email ?? "" },
                });
                window.location.href = checkoutUrl;
              } catch {
                throw new Error("Card top-ups are coming soon. Please check back shortly.");
              }
            }}
          />
          <Button onClick={() => setWithdrawOpen(true)} disabled={!wallets.length || !methods?.length}>
            <ArrowUpRight className="h-4 w-4" /> {t("withdraw.cta")}
          </Button>
        </div>
      </div>

      {/* Balance cards */}
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {wallets.length ? wallets.map((w) => (
          <Card key={w.currency} className="relative overflow-hidden p-5 sm:col-span-1">
            <WalletIcon className="absolute -end-3 -top-3 h-20 w-20 text-primary/10" />
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Available · {w.currency}</div>
            <div className="mt-1 font-display text-3xl font-bold">{Number(w.available).toFixed(2)}</div>
            <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> In escrow: {Number(w.in_escrow).toFixed(2)}
            </div>
          </Card>
        )) : (
          <Card className="p-5 text-sm text-muted-foreground">{t("wallet.empty")}</Card>
        )}
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Last funds added</div>
          {lastDeposit ? (
            <>
              <div className="mt-1 font-display text-xl font-semibold">{money(lastDeposit.currency, lastDeposit.amount)}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {format(new Date(lastDeposit.created_at), "d MMM yyyy, HH:mm")}
                {lastDeposit.payment_method && ` · ${METHOD_META[lastDeposit.payment_method as MethodType]?.label ?? lastDeposit.payment_method}`}
              </div>
            </>
          ) : <div className="mt-1 text-sm text-muted-foreground">No deposits yet</div>}
        </Card>
        <Card className="p-5">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Last withdrawal</div>
          {lastWithdrawal ? (
            <>
              <div className="mt-1 font-display text-xl font-semibold">{money(lastWithdrawal.currency, lastWithdrawal.amount)}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {format(new Date(lastWithdrawal.requested_at), "d MMM yyyy")} · {METHOD_META[lastWithdrawal.method_type as MethodType]?.label}
              </div>
              {pendingOut > 0 && <div className="mt-1 text-xs text-primary">{pendingOut.toFixed(2)} on the way</div>}
            </>
          ) : <div className="mt-1 text-sm text-muted-foreground">No withdrawals yet</div>}
        </Card>
      </div>

      <Tabs defaultValue="history" className="mt-10">
        <TabsList>
          <TabsTrigger value="history">Payment history</TabsTrigger>
          <TabsTrigger value="withdrawals">Withdrawals</TabsTrigger>
          <TabsTrigger value="methods">Payout methods</TabsTrigger>
        </TabsList>

        <TabsContent value="history" className="mt-4">
          <HistoryList txs={txs} />
        </TabsContent>

        <TabsContent value="withdrawals" className="mt-4 space-y-2">
          {wds.map((w) => {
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
                        To {Meta?.label ?? w.method_type} · {mask(w.method_type, w.account_identifier)}
                        {w.holder_name && ` · ${w.holder_name}`}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        Requested {format(new Date(w.requested_at), "d MMM yyyy, HH:mm")}
                        {w.processed_at && ` · Updated ${format(new Date(w.processed_at), "d MMM yyyy")}`}
                        {w.reference && ` · Ref ${w.reference}`}
                      </div>
                      {Number(w.fee_amount) > 0 && (
                        <div className="text-xs text-muted-foreground">
                          Fee {Number(w.fee_amount).toFixed(2)} · You receive {(Number(w.amount) - Number(w.fee_amount)).toFixed(2)}
                        </div>
                      )}
                      {w.admin_note && <div className="mt-1 text-xs italic text-muted-foreground">“{w.admin_note}”</div>}
                    </div>
                  </div>
                  <div className={`flex items-center gap-1 text-xs font-medium ${st.cls}`}>
                    <StIcon className={`h-3.5 w-3.5 ${w.status === "processing" ? "animate-spin" : ""}`} /> {st.label}
                  </div>
                </div>
                <StatusTrack status={w.status} />
              </Card>
            );
          })}
          {!wds.length && <Card className="p-6 text-sm text-muted-foreground">{t("withdraw.noHistory")}</Card>}
        </TabsContent>

        <TabsContent value="methods" className="mt-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Where Trine sends your money when you withdraw.</p>
            <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add method</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {(methods ?? []).map((m: any) => {
              const Meta = METHOD_META[m.method_type as MethodType];
              const Icon = Meta?.icon ?? Banknote;
              return (
                <Card key={m.id} className="flex flex-col justify-between gap-4 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-secondary p-2"><Icon className="h-5 w-5 text-primary" /></div>
                      <div>
                        <div className="text-sm font-semibold">{m.nickname || Meta?.label}</div>
                        <div className="text-xs text-muted-foreground">{Meta?.group}{m.bank_name && ` · ${m.bank_name}`}</div>
                      </div>
                    </div>
                    {m.is_default && <Badge variant="outline" className="gap-1"><Star className="h-3 w-3" /> Default</Badge>}
                  </div>
                  <div>
                    <div className="font-mono text-sm tracking-wide">{mask(m.method_type, m.account_identifier)}</div>
                    {m.holder_name && <div className="text-xs text-muted-foreground">{m.holder_name}</div>}
                  </div>
                  <div className="flex gap-2">
                    {!m.is_default && (
                      <Button size="sm" variant="ghost" onClick={async () => { await setDefaultFn({ data: { id: m.id } }); invalidate(); }}>
                        Make default
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="text-destructive"
                      onClick={async () => {
                        if (!confirm("Remove this payout method?")) return;
                        await delMethodFn({ data: { id: m.id } }); invalidate(); toast.success("Removed");
                      }}>
                      <Trash2 className="h-4 w-4" /> Remove
                    </Button>
                  </div>
                </Card>
              );
            })}
            {!methods?.length && (
              <Card className="p-6 text-sm text-muted-foreground sm:col-span-2">
                No payout methods yet. Add a mobile wallet, bank account, card, PayPal or Payoneer to withdraw.
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <AddMethodDialog open={addOpen} onOpenChange={setAddOpen} onDone={invalidate} />
      <WithdrawDialog open={withdrawOpen} onOpenChange={setWithdrawOpen} wallets={wallets}
        methods={(methods ?? []) as any[]} fees={fees ?? {}} onDone={invalidate} />
    </div>
  );
}

function StatusTrack({ status }: { status: string }) {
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
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const rows = txs.filter((x) => filter === "all" || (filter === "in" ? INCOMING.has(x.kind) : !INCOMING.has(x.kind)));
  return (
    <div>
      <div className="mb-3 flex gap-2">
        {(["all", "in", "out"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
            {f === "all" ? "All" : f === "in" ? "Money in" : "Money out"}
          </Button>
        ))}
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
                  <div className="text-sm font-semibold">{KIND_LABEL[tx.kind] ?? tx.kind}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {format(new Date(tx.created_at), "d MMM yyyy, HH:mm")}
                    {tx.payment_method && ` · ${METHOD_META[tx.payment_method as MethodType]?.label ?? tx.payment_method}`}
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
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Receipt className="h-4 w-4" /> Nothing here yet.</div>
        )}
      </Card>
    </div>
  );
}

function AddMethodDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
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
    onSuccess: () => { toast.success("Payout method saved"); reset(); onOpenChange(false); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? "Couldn't save"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add payout method</DialogTitle>
          <DialogDescription>Details are only used to send your withdrawals and are shown masked.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-4 gap-2">
          {METHOD_ORDER.map((m) => {
            const M = METHOD_META[m]; const Icon = M.icon;
            return (
              <button key={m} type="button" onClick={() => { setType(m); setIdent(""); }}
                className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-[11px] leading-tight transition ${type === m ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                <Icon className="h-4 w-4" /> {M.label}
              </button>
            );
          })}
        </div>
        <div className="space-y-3">
          <div>
            <Label>{meta.field}</Label>
            <Input className="mt-1.5 font-mono" value={ident} onChange={(e) => setIdent(e.target.value)} placeholder={meta.placeholder}
              inputMode={type === "paypal" || type === "payoneer" ? "email" : type === "instapay" ? "text" : "numeric"} />
          </div>
          {needsHolder && (
            <div>
              <Label>{type === "card" ? "Name on card" : "Account holder name"}</Label>
              <Input className="mt-1.5" value={holder} onChange={(e) => setHolder(e.target.value)} />
            </div>
          )}
          {type === "bank_account" && (
            <div>
              <Label>Bank name</Label>
              <Input className="mt-1.5" value={bank} onChange={(e) => setBank(e.target.value)} placeholder="e.g. CIB, NBE, Banque Misr" />
            </div>
          )}
          {(type === "paypal" || type === "payoneer") && (
            <div>
              <Label>Country you live in</Label>
              <Input className="mt-1.5 uppercase" maxLength={2} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="EG" />
              {paypalBlocked && (
                <p className="mt-1 text-xs text-destructive">PayPal can't receive money in Egypt. Use Payoneer, a bank account or a local wallet.</p>
              )}
            </div>
          )}
          <div>
            <Label>Nickname (optional)</Label>
            <Input className="mt-1.5" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="e.g. My salary account" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} /> Use as default
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={mut.isPending || ident.trim().length < 3 || paypalBlocked || (needsHolder && !holder.trim())}
            onClick={() => mut.mutate()}>
            {mut.isPending ? "Saving…" : "Save method"}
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
  const requestFn = useServerFn(requestWithdrawal);
  const [currency, setCurrency] = useState("");
  const [amount, setAmount] = useState("");
  const [methodId, setMethodId] = useState("");
  const cur = currency || wallets[0]?.currency || "";
  const mid = methodId || methods.find((m) => m.is_default)?.id || methods[0]?.id || "";
  const w = wallets.find((x) => x.currency === cur);
  const method = methods.find((m) => m.id === mid);
  const amt = Number(amount) || 0;
  const fee = useMemo(() => Math.round(amt * (fees[method?.method_type] ?? 0) * 100) / 100, [amt, fees, method]);
  const tooMuch = !!w && amt > Number(w.available);

  const mut = useMutation({
    mutationFn: () => requestFn({ data: { amount: amt, currency: cur, payout_method_id: mid } }),
    onSuccess: (r: any) => { toast.success(`Withdrawal requested · Ref ${r.reference}`); setAmount(""); onOpenChange(false); onDone(); },
    onError: (e: any) => toast.error(e?.message ?? "Couldn't request withdrawal"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Withdraw funds</DialogTitle>
          <DialogDescription>Our team reviews and sends withdrawals, usually within 1–3 business days.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Currency</Label>
              <Select value={cur} onValueChange={setCurrency}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>{wallets.map((x) => <SelectItem key={x.currency} value={x.currency}>{x.currency}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Amount</Label>
              <Input type="number" min="1" step="0.01" className="mt-1.5" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          {w && (
            <button type="button" className="text-xs text-primary underline-offset-2 hover:underline" onClick={() => setAmount(String(w.available))}>
              Available: {money(w.currency, w.available)} — withdraw all
            </button>
          )}
          <div>
            <Label>Send to</Label>
            <Select value={mid} onValueChange={setMethodId}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                {methods.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.nickname || METHOD_META[m.method_type as MethodType]?.label} · {mask(m.method_type, m.account_identifier)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {amt > 0 && (
            <Card className="space-y-1 bg-secondary/40 p-3 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span>{amt.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Transfer fee</span><span>−{fee.toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-border pt-1 font-semibold"><span>You receive</span><span>{money(cur, amt - fee)}</span></div>
            </Card>
          )}
          {tooMuch && <p className="text-xs text-destructive">That's more than your available balance.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={mut.isPending || amt <= 0 || !cur || !mid || tooMuch} onClick={() => mut.mutate()}>
            {mut.isPending ? "Sending…" : "Confirm withdrawal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
