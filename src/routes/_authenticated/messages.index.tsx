import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMyThreads } from "@/lib/messaging.functions";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useTranslation } from "@/i18n/use-translation";
import { formatDistanceToNowStrict } from "@/i18n/dates";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/messages/")({
  head: () => ({ meta: [{"title": "Messages — Trine"}, {"name": "description", "content": "View your conversations with clients and freelancers on Trine."}, {"property": "og:title", "content": "Messages — Trine"}, {"property": "og:description", "content": "View your conversations with clients and freelancers on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: MessagesIndex,
});

type ConversationThread = {
  id: string;
  client_id: string;
  freelancer_id: string;
  last_message_at: string;
  other: { id: string; display_name: string | null; avatar_url: string | null } | null;
};

function ConversationRow({ thread, currentUserId }: { thread: ConversationThread; currentUserId?: string }) {
  const [isOnline, setIsOnline] = useState(false);
  const otherId = thread.client_id === currentUserId ? thread.freelancer_id : thread.client_id;
  const name = thread.other?.display_name ?? "—";

  useEffect(() => {
    if (!thread.id || !otherId || !currentUserId) return;
    let active = true;
    const channel = supabase.channel(`chat-presence:${thread.id}`, {
      config: { presence: { key: currentUserId } },
    });
    const refresh = () => {
      const state = channel.presenceState() as Record<string, unknown[]>;
      if (active) setIsOnline(!!state[otherId]?.length);
    };
    channel
      .on("presence", { event: "sync" }, refresh)
      .on("presence", { event: "join" }, refresh)
      .on("presence", { event: "leave" }, refresh)
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [thread.id, otherId, currentUserId]);

  return (
    <Link to="/messages/$threadId" params={{ threadId: thread.id }} className="block">
      <Card className="flex items-center gap-4 rounded-2xl border-border/70 bg-card/90 p-4 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-elevated sm:p-5">
        <div className="relative shrink-0">
          <Avatar className="h-12 w-12 ring-1 ring-border">
            {thread.other?.avatar_url ? <AvatarImage src={thread.other.avatar_url} alt={name} className="object-cover" /> : null}
            <AvatarFallback>{(name || "?").slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          {isOnline && <span className="absolute bottom-0 end-0 h-3.5 w-3.5 rounded-full border-2 border-card bg-emerald-500" aria-label="Online" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-foreground">{name}</div>
          <div className="text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(thread.last_message_at))}</div>
        </div>
        {isOnline && <span className="text-xs font-medium text-emerald-600">Online</span>}
      </Card>
    </Link>
  );
}

function MessagesIndex() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const fn = useServerFn(listMyThreads);
  const { data } = useQuery({ queryKey: ["threads"], queryFn: () => fn() });
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="rounded-[2rem] border border-primary/15 bg-gradient-to-br from-card via-card to-accent/60 p-6 shadow-soft sm:p-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary/70">TRINE INBOX</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">{t("nav.messages")}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Keep your project conversations, updates, and decisions in one place.</p>
      </div>
      <div className="mt-6 space-y-3">
        {(data ?? []).map((th) => (
          <ConversationRow key={th.id} thread={th as ConversationThread} currentUserId={user?.id} />
        ))}
        {!data?.length && <Card className="rounded-2xl border-dashed border-border bg-card/70 p-10 text-center shadow-none"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary"><span className="text-2xl">✉</span></div><p className="mt-4 font-semibold text-foreground">{t("messages.empty")}</p><p className="mt-2 text-sm text-muted-foreground">Start by exploring projects or connecting with a client or freelancer.</p></Card>}
      </div>
    </div>
  );
}
