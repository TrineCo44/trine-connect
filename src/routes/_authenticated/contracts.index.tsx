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
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="rounded-[2rem] border border-primary/15 bg-gradient-to-br from-card via-card to-accent/60 p-6 shadow-soft sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary/70">TRINE WORKSPACE</p><h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">{t("nav.contracts")}</h1><p className="mt-2 text-sm leading-6 text-muted-foreground">Track active projects, milestones, and completed work in one place.</p></div>
      <div className="mt-6"><ReviewPrompts /></div>
      <div className="mt-6 grid gap-3">
        {(data ?? []).map((c) => {
          const other = user?.id === c.client_id ? c.freelancer : c.client;
          return (
            <Link to="/contracts/$id" params={{ id: c.id }} key={c.id}>
              <Card className="flex items-center justify-between rounded-2xl border-border/70 bg-card/90 p-5 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-elevated">
                <div>
                  <div className="font-semibold">{other?.display_name ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">{c.currency} {c.total_amount}</div>
                </div>
                <Badge variant="secondary">{ui(c.status)}</Badge>
              </Card>
            </Link>
          );
        })}
        {!data?.length && <Card className="rounded-2xl border-dashed bg-card/70 p-10 text-center text-muted-foreground shadow-none">{ui("No contracts yet.")}</Card>}
      </div>
    </div>
  );
}
