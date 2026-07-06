import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { getMyWallet } from "@/lib/contracts.functions";
import { Card } from "@/components/ui/card";
import { formatDistanceToNowStrict } from "date-fns";

export const Route = createFileRoute("/_authenticated/wallet")({
  component: WalletPage,
});

function WalletPage() {
  const { t } = useTranslation();
  const fn = useServerFn(getMyWallet);
  const { data } = useQuery({ queryKey: ["my-wallet"], queryFn: () => fn() });

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{t("wallet.title")}</h1>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {(data?.wallets ?? []).map((w) => (
          <Card key={`${w.user_id}-${w.currency}`} className="p-5">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{w.currency}</div>
            <div className="mt-1 font-display text-3xl font-bold">{Number(w.available).toFixed(2)}</div>
            <div className="mt-1 text-xs text-muted-foreground">{t("wallet.inEscrow")}: {Number(w.in_escrow).toFixed(2)}</div>
          </Card>
        ))}
        {!data?.wallets?.length && <Card className="p-6 text-muted-foreground sm:col-span-2">{t("wallet.empty")}</Card>}
      </div>

      <h2 className="mt-10 mb-4 font-display text-xl font-semibold">{t("wallet.transactions")}</h2>
      <div className="space-y-2">
        {(data?.transactions ?? []).map((tx) => (
          <Card key={tx.id} className="flex items-center justify-between p-4">
            <div>
              <div className="text-sm font-semibold">{t(`wallet.kind.${tx.kind}`)}</div>
              <div className="text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(tx.created_at))} ago</div>
            </div>
            <div className="font-mono font-semibold">{tx.currency} {Number(tx.amount).toFixed(2)}</div>
          </Card>
        ))}
        {!data?.transactions?.length && <Card className="p-6 text-muted-foreground">{t("wallet.empty")}</Card>}
      </div>
    </div>
  );
}
