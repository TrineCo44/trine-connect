import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "@/i18n/use-translation";
import { listMyContracts } from "@/lib/contracts.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/use-auth";
import { ReviewPrompts } from "@/components/reviews/review-prompts";

export const Route = createFileRoute("/_authenticated/contracts/")({
  head: () => ({ meta: [{"title": "My contracts — Trine"}, {"name": "description", "content": "View your active and completed freelance contracts on Trine."}, {"property": "og:title", "content": "My contracts — Trine"}, {"property": "og:description", "content": "View your active and completed freelance contracts on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: ContractsList,
});

function ContractsList() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const fn = useServerFn(listMyContracts);
  const { data } = useQuery({ queryKey: ["my-contracts"], queryFn: () => fn() });
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{t("nav.contracts")}</h1>
      <div className="mt-6"><ReviewPrompts /></div>
      <div className="mt-6 grid gap-3">
        {(data ?? []).map((c) => {
          const other = user?.id === c.client_id ? c.freelancer : c.client;
          return (
            <Link to="/contracts/$id" params={{ id: c.id }} key={c.id}>
              <Card className="flex items-center justify-between p-5 hover:bg-muted/50">
                <div>
                  <div className="font-semibold">{other?.display_name ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">{c.currency} {c.total_amount}</div>
                </div>
                <Badge variant="secondary">{ui(c.status)}</Badge>
              </Card>
            </Link>
          );
        })}
        {!data?.length && <Card className="p-8 text-center text-muted-foreground">{ui("No contracts yet.")}</Card>}
      </div>
    </div>
  );
}
