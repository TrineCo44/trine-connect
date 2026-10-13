import { appLocale } from "@/i18n/dates";
import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { adminFinancials, type FinanceRange } from "@/lib/finance.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Coins, Percent, Clock, Scale } from "lucide-react";

export const Route = createFileRoute("/_authenticated/finance-admin")({
  component: FinanceAdmin,
  head: () => ({
    meta: [
      { title: "Financial Reporting · Trine Admin" },
      { name: "description", content: "Admin financial reporting for Trine: GMV, commission collected, pending payouts and wallet reconciliation." },
      { property: "og:title", content: "Financial Reporting · Trine Admin" },
      { property: "og:description", content: "GMV, commission, pending payouts and wallet reconciliation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const RANGES: { value: FinanceRange; label: string }[] = [
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "all_time", label: "All time" },
];

function money(n: number, c: string) {
  return `${Number(n).toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c}`;
}

function TotalsCard({ label, totals, icon: Icon, tone }: {
  label: string; totals: Record<string, number>; icon: any; tone?: string;
}) {
  const ui = useUi();
  const entries = Object.entries(totals ?? {});
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <Icon className={`h-4 w-4 ${tone ?? "text-primary"}`} />
      </div>
      {entries.length === 0 ? (
        <div className="mt-2 font-display text-2xl font-bold text-muted-foreground">—</div>
      ) : (
        entries.map(([cur, amt]) => (
          <div key={cur} className="mt-2 font-display text-2xl font-bold tabular-nums text-foreground">
            {money(amt, cur)}
          </div>
        ))
      )}
    </Card>
  );
}

function FinanceAdmin() {
  const ui = useUi();
  const { t } = useTranslation();
  const [range, setRange] = useState<FinanceRange>("all_time");
  const fn = useServerFn(adminFinancials);
  const { data, error, isLoading } = useQuery({
    queryKey: ["fin-admin", range],
    queryFn: () => fn({ data: { range } }),
    retry: false,
  });

  if (isLoading) return <div className="p-10 text-muted-foreground">{t("common.loading")}</div>;
  if (error) return <div className="p-10 text-destructive">{ui("Forbidden — admin only.")}</div>;

  const recon = data?.reconciliation ?? {};

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-foreground">{ui("Financial reporting")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
             {ui("Released milestone volume, commission earned and wallet reconciliation.")} </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild><Link to="/tracker-admin">{ui("Payments queue")}</Link></Button>
          <Button variant="outline" size="sm" asChild><Link to="/reports-admin">{ui("Reports")}</Link></Button>
        </div>
      </div>

      <div className="mt-5 flex gap-2">
        {RANGES.map((r) => (
          <Button
            key={r.value}
            size="sm"
            variant={range === r.value ? "default" : "outline"}
            onClick={() => setRange(r.value)}
          >
            {ui(r.label)}
          </Button>
        ))}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TotalsCard label={ui("Total GMV (released)")} totals={data?.gmv ?? {}} icon={Coins} />
        <TotalsCard label={ui("Commission collected")} totals={data?.commission ?? {}} icon={Percent} tone="text-emerald-500" />
        <TotalsCard label={ui("Pending payouts")} totals={data?.pendingPayouts ?? {}} icon={Clock} tone="text-amber-500" />
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{ui("Invoices")}</div>
            <Scale className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-foreground">
            {data?.invoiceCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{ui("In selected range")}</div>
        </Card>
      </div>

      <h2 className="mt-10 font-display text-xl font-semibold text-foreground">{ui("Wallet reconciliation")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
         {ui("Confirmed deposits minus confirmed payouts — this is the balance the platform wallet should currently show.")} </p>
      <Card className="mt-3 divide-y divide-border/60">
        {Object.keys(recon).length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">{ui("No confirmed transactions in this range.")}</div>
        ) : (
          Object.entries(recon).map(([cur, r]: any) => (
            <div key={cur} className="p-4">
              <div className="flex items-center justify-between">
                <Badge variant="outline">{cur}</Badge>
                <div className="text-end">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{ui("Expected wallet balance")}</div>
                  <div className="font-display text-2xl font-bold tabular-nums text-primary">{money(r.expected, cur)}</div>
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div className="rounded-md border border-border/60 p-3">
                  <div className="text-xs text-muted-foreground">{ui("Confirmed deposits in")}</div>
                  <div className="mt-1 font-semibold tabular-nums text-emerald-500">+{money(r.deposits, cur)}</div>
                </div>
                <div className="rounded-md border border-border/60 p-3">
                  <div className="text-xs text-muted-foreground">{ui("Confirmed payouts out")}</div>
                  <div className="mt-1 font-semibold tabular-nums text-destructive">−{money(r.payouts, cur)}</div>
                </div>
                <div className="rounded-md border border-border/60 p-3">
                  <div className="text-xs text-muted-foreground">{ui("of which commission")}</div>
                  <div className="mt-1 font-semibold tabular-nums text-foreground">{money(r.commission, cur)}</div>
                </div>
              </div>
            </div>
          ))
        )}
      </Card>

      <h2 className="mt-10 font-display text-xl font-semibold text-foreground">{ui("Recent invoices")}</h2>
      <Card className="mt-3 divide-y divide-border/60">
        {(data?.invoices ?? []).length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">{ui("No invoices in this range.")}</div>
        ) : (
          (data?.invoices ?? []).map((inv: any) => (
            <div key={inv.invoice_number} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div className="min-w-0">
                <div className="font-semibold text-foreground">{inv.invoice_number}</div>
                <div className="truncate text-muted-foreground">
                  {inv.job_title} · {inv.client_name ?? "—"} → {inv.freelancer_name ?? "—"}
                </div>
              </div>
              <div className="text-end tabular-nums">
                <div className="font-semibold text-foreground">{money(inv.gross_amount, inv.currency)}</div>
                <div className="text-xs text-muted-foreground">
                   {ui("fee")} {money(inv.commission_amount, inv.currency)}  {ui("· net")} {money(inv.net_amount, inv.currency)}
                </div>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
