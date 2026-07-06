import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminOverview } from "@/lib/admin.functions";
import { Card } from "@/components/ui/card";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminPage,
});

function AdminPage() {
  const { t } = useTranslation();
  const fn = useServerFn(getAdminOverview);
  const { data, error, isLoading } = useQuery({ queryKey: ["admin-overview"], queryFn: () => fn(), retry: false });

  if (isLoading) return <div className="p-10 text-muted-foreground">{t("common.loading")}</div>;
  if (error) return <div className="p-10 text-destructive">Forbidden — admin only.</div>;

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
