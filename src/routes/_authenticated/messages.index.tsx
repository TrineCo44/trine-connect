import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMyThreads } from "@/lib/messaging.functions";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n/use-translation";
import { formatDistanceToNowStrict } from "@/i18n/dates";

export const Route = createFileRoute("/_authenticated/messages/")({
  head: () => ({ meta: [{"title": "Messages — Trine"}, {"name": "description", "content": "View your conversations with clients and freelancers on Trine."}, {"property": "og:title", "content": "Messages — Trine"}, {"property": "og:description", "content": "View your conversations with clients and freelancers on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: MessagesIndex,
});

function MessagesIndex() {
  const { t } = useTranslation();
  const fn = useServerFn(listMyThreads);
  const { data } = useQuery({ queryKey: ["threads"], queryFn: () => fn() });
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="rounded-[2rem] border border-primary/15 bg-gradient-to-br from-card via-card to-accent/60 p-6 shadow-soft sm:p-8">\n        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary/70">TRINE INBOX</p>\n        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">{t("messages.title")}</h1>\n        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Keep your project conversations, updates, and decisions in one place.</p>\n      </div>
      <div className="mt-6 space-y-3">
        {(data ?? []).map((th) => (
          <Link key={th.id} to="/messages/$threadId" params={{ threadId: th.id }}>
            <Card className="flex items-center justify-between rounded-2xl border-border/70 bg-card/90 p-5 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-elevated">
              <div>
                <div className="font-semibold text-foreground">{th.other?.display_name ?? "—"}</div>
                <div className="text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(th.last_message_at))}</div>
              </div>
            </Card>
          </Link>
        ))}
        {!data?.length && <Card className="rounded-2xl border-dashed border-border bg-card/70 p-10 text-center shadow-none"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary"><span className="text-2xl">✉</span></div><p className="mt-4 font-semibold text-foreground">{t("messages.empty")}</p><p className="mt-2 text-sm text-muted-foreground">Start by exploring projects or connecting with a client or freelancer.</p></Card>}
      </div>
    </div>
  );
}
