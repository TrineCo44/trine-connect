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
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{t("messages.title")}</h1>
      <div className="mt-6 space-y-2">
        {(data ?? []).map((th) => (
          <Link key={th.id} to="/messages/$threadId" params={{ threadId: th.id }}>
            <Card className="flex items-center justify-between p-4 hover:bg-muted/50">
              <div>
                <div className="font-semibold">{th.other?.display_name ?? "—"}</div>
                <div className="text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(th.last_message_at))}</div>
              </div>
            </Card>
          </Link>
        ))}
        {!data?.length && <Card className="p-8 text-center text-muted-foreground">{t("messages.empty")}</Card>}
      </div>
    </div>
  );
}
