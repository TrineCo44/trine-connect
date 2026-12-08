import { useUi } from "@/i18n/ui";
import { appLocale } from "@/i18n/dates";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { listMyInvoices, getMyEarnings } from "@/lib/finance.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Printer, TrendingUp, Wallet, Clock, FileText } from "lucide-react";
import appCss from "@/styles.css?url";

export const Route = createFileRoute("/_authenticated/earnings")({
  component: EarningsPage,
  head: () => ({
    meta: [
      { title: "My Earnings & Invoices · Trine" },
      { name: "description", content: "Track your freelance earnings, monthly income and download invoices for every released milestone on Trine." },
      { property: "og:title", content: "My Earnings & Invoices · Trine" },
      { property: "og:description", content: "Total earned, pending balance, monthly earnings and printable invoices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function money(n: number, c: string) {
  return `${Number(n).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c}`;
}

function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, 1)).toLocaleDateString(appLocale(), { month: "short", year: "2-digit" });
}

function StatCard({ label, value, hint, icon: Icon, tone }: {
  label: string; value: string; hint?: string; icon: any; tone?: string;
}) {
  const ui = useUi();
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <Icon className={`h-4 w-4 ${tone ?? "text-primary"}`} />
      </div>
      <div className="mt-2 font-display text-2xl font-bold tabular-nums text-foreground">{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
    </Card>
  );
}

function EarningsPage() {
  const ui = useUi();
  const { t } = useTranslation();
  const earningsFn = useServerFn(getMyEarnings);
  const invoicesFn = useServerFn(listMyInvoices);

  const { data: e, isLoading, isError: earningsError, refetch: refetchEarnings } = useQuery({ queryKey: ["my-earnings"], queryFn: () => earningsFn(), retry: false });
  const { data: invoices, isError: invoicesError, refetch: refetchInvoices } = useQuery({ queryKey: ["my-invoices"], queryFn: () => invoicesFn(), retry: false });
  const [open, setOpen] = useState<any | null>(null);

  const cur = e?.currency ?? "USD";
  const max = useMemo(() => Math.max(1, ...(e?.months ?? []).map((m) => m.amount)), [e]);
  const delta = (e?.thisMonth ?? 0) - (e?.lastMonth ?? 0);

  if (isLoading) return <div className="p-10 text-muted-foreground">{t("common.loading")}</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="print:hidden">
        <h1 className="font-display text-3xl font-bold text-primary">{ui("My Earnings")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
           {ui("Freelancers receive 100% of the agreed milestone amount. Clients pay the 5% platform fee separately when funding; earnings update when a milestone is released.")} </p>

        {earningsError && (
          <Card role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 border-destructive/30 bg-destructive/5 p-4">
            <p className="text-sm text-destructive">{ui("Your earnings summary could not be loaded. Please try again.")}</p>
            <Button size="sm" variant="outline" onClick={() => void refetchEarnings()}>{ui("Try again")}</Button>
          </Card>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label={ui("Total earned")} value={money(e?.totalNet ?? 0, cur)} hint={`${e?.invoiceCount ?? 0} ${ui("Invoices")}`} icon={Wallet} />
          <StatCard label={ui("Pending balance")} value={money(e?.pendingApproved ?? 0, cur)} hint={ui("Approved, not yet released")} icon={Clock} tone="text-warning" />
          <StatCard label={ui("In escrow")} value={money(e?.inEscrow ?? 0, cur)} hint={ui("Funded or delivered")} icon={Clock} />
          <StatCard
            label={ui("This month")}
            value={money(e?.thisMonth ?? 0, cur)}
            hint={`${ui("Last month")} ${money(e?.lastMonth ?? 0, cur)} · ${delta >= 0 ? "+" : ""}${money(delta, cur)}`}
            icon={TrendingUp}
            tone={delta >= 0 ? "text-success" : "text-destructive"}
          />
        </div>

        <Tabs defaultValue="chart" className="mt-8">
          <TabsList>
            <TabsTrigger value="chart">{ui("Earnings by month")}</TabsTrigger>
            <TabsTrigger value="invoices">{ui("Invoices")}</TabsTrigger>
          </TabsList>

          <TabsContent value="chart" className="mt-4">
            <Card className="p-5">
              {(e?.months ?? []).length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">{ui("No earnings yet.")}</div>
              ) : (
                <>
                  <div className="flex h-48 items-end gap-2">
                    {(e?.months ?? []).map((m) => (
                      <div key={m.month} className="flex flex-1 flex-col items-center justify-end gap-2">
                        <span className="text-[10px] tabular-nums text-muted-foreground">{m.amount.toFixed(0)}</span>
                        <div
                          className="w-full rounded-t-md bg-primary/80 transition-all hover:bg-primary"
                          style={{ height: `${Math.max(4, (m.amount / max) * 100)}%` }}
                          title={`${monthLabel(m.month)}: ${money(m.amount, cur)}`}
                        />
                        <span className="text-[10px] text-muted-foreground">{monthLabel(m.month)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 divide-y divide-border/60 border-t border-border/60">
                    {[...(e?.months ?? [])].reverse().map((m) => (
                      <div key={m.month} className="flex items-center justify-between py-2 text-sm">
                        <span className="text-muted-foreground">{monthLabel(m.month)}</span>
                        <span className="font-semibold tabular-nums text-foreground">{money(m.amount, cur)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="invoices" className="mt-4">
            <Card className="divide-y divide-border/60">
              {invoicesError ? (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-6">
                  <span className="text-sm text-destructive">{ui("Invoices could not be loaded. Please try again.")}</span>
                  <Button size="sm" variant="outline" onClick={() => void refetchInvoices()}>{ui("Try again")}</Button>
                </div>
              ) : (invoices ?? []).length === 0 ? (
                <div className="p-10 text-center text-sm text-muted-foreground">{ui("No invoices yet.")}</div>
              ) : (
                (invoices ?? []).map((inv: any) => (
                  <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        <span className="font-semibold text-foreground">{inv.invoice_number}</span>
                        <Badge variant="outline" className="text-[10px] uppercase">{ui(inv.role)}</Badge>
                      </div>
                      <div className="mt-1 truncate text-sm text-muted-foreground">
                        {inv.job_title} · {inv.milestone_title}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(inv.issued_at).toLocaleDateString(appLocale())} · {inv.role === "freelancer" ? `${ui("Client:")} ${inv.client_name ?? "—"}` : `${ui("Freelancer:")} ${inv.freelancer_name ?? "—"}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-end">
                        <div className="font-display text-lg font-bold tabular-nums text-foreground">
                          {money(inv.net_amount, inv.currency)}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                           {ui("gross")} {money(inv.gross_amount, inv.currency)}  {ui("· fee")} {money(inv.commission_amount, inv.currency)}
                        </div>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => setOpen(inv)}>{ui("View")}</Button>
                    </div>
                  </div>
                ))
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{ui("Invoice")} {open?.invoice_number}</DialogTitle>
          </DialogHeader>
          {open ? <InvoiceDoc inv={open} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InvoiceDoc({ inv }: { inv: any }) {
  const ui = useUi();
  function print() {
    const html = document.getElementById("invoice-doc")?.innerHTML ?? "";
    const w = window.open("", "_blank", "width=800,height=900");
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>${inv.invoice_number}</title><link rel="stylesheet" href="${appCss}">
      <style>body{font-family:var(--font-sans),ui-sans-serif,system-ui,sans-serif;padding:40px;background:var(--background);color:var(--foreground)}
      table{width:100%;border-collapse:collapse;margin-top:16px}
      td,th{padding:8px 0;text-align:start;border-bottom:1px solid var(--border);font-size:14px}
      .tot{font-weight:700;font-size:16px;border-bottom:none}
      h1{font-size:20px;margin:0 0 4px} .muted{color:var(--muted-foreground);font-size:12px}</style>
      </head><body>${html}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  return (
    <div>
      <div id="invoice-doc" className="rounded-lg border border-border/60 bg-card p-5 text-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-lg font-bold text-primary">Trine</h1>
            <div className="muted text-xs text-muted-foreground">{ui("Milestone payment invoice")}</div>
          </div>
          <div className="text-end text-xs text-muted-foreground">
            <div className="font-semibold text-foreground">{inv.invoice_number}</div>
            <div>{new Date(inv.issued_at).toLocaleDateString(appLocale())}</div>
          </div>
        </div>
        <table>
          <tbody>
            <tr><th>{ui("Job")}</th><td className="text-end">{inv.job_title}</td></tr>
            <tr><th>{ui("Milestone")}</th><td className="text-end">{inv.milestone_title}</td></tr>
            <tr><th>{ui("Client")}</th><td className="text-end">{inv.client_name ?? "—"}</td></tr>
            <tr><th>{ui("Freelancer")}</th><td className="text-end">{inv.freelancer_name ?? "—"}</td></tr>
            <tr><th>{ui("Gross amount")}</th><td className="text-end">{money(inv.gross_amount, inv.currency)}</td></tr>
            <tr><th>{ui("Freelancer commission")}</th><td className="text-end">−{money(inv.commission_amount, inv.currency)}</td></tr>
            <tr className="tot"><th>{ui("Net paid")}</th><td className="text-end">{money(inv.net_amount, inv.currency)}</td></tr>
          </tbody>
        </table>
        <div className="muted mt-4 text-xs text-muted-foreground">
           {ui("Paid via mobile wallet transfer, confirmed by Trine operations.")} </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button size="sm" onClick={print}><Printer className="me-1 h-4 w-4" />  {ui("Print / Save PDF")}</Button>
      </div>
    </div>
  );
}
