import { useUi } from "@/i18n/ui";
import { notificationCopy } from "@/i18n/notifications";
import { useEffect, useState, useCallback } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNowStrict } from "@/i18n/dates";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export function NotificationBell({ userId }: { userId: string }) {
  const ui = useUi();
  const [items, setItems] = useState<Notification[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("notifications")
      .select("id, kind, title, body, link, read_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    setItems((data as Notification[]) ?? []);
  }, [userId]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setItems((prev) => [payload.new as Notification, ...prev].slice(0, 20));
          } else if (payload.eventType === "UPDATE") {
            setItems((prev) => prev.map((item) => item.id === (payload.new as Notification).id ? payload.new as Notification : item));
          } else if (payload.eventType === "DELETE") {
            setItems((prev) => prev.filter((item) => item.id !== (payload.old as Notification).id));
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, load]);

  const unread = items.filter((n) => !n.read_at).length;

  const markRead = async (n: Notification) => {
    if (n.read_at) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: now } : x)));
    await supabase.from("notifications").update({ read_at: now }).eq("id", n.id);
  };

  const markAllRead = async () => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((x) => (x.read_at ? x : { ...x, read_at: now })));
    await supabase.from("notifications").update({ read_at: now }).eq("user_id", userId).is("read_at", null);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full border border-primary-foreground/60 bg-primary-foreground/15 text-primary-foreground shadow-sm hover:bg-primary-foreground/25 hover:text-primary-foreground" aria-label={ui("Notifications")}>
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-background px-1 text-[10px] font-bold text-primary ring-2 ring-primary">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="px-1 py-0">{ui("Notifications")}</DropdownMenuLabel>
          {unread > 0 && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <CheckCheck className="h-3 w-3" />  {ui("Mark all read")} </button>
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />
        <div className="max-h-96 overflow-y-auto">
          {items.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">{ui("No notifications yet.")}</div>
          ) : (
            items.map((n) => {
              const copy = notificationCopy(n, ui);
              const body = (
                <div className={`flex flex-col gap-0.5 px-3 py-2.5 text-start ${n.read_at ? "opacity-60" : "bg-primary/5"}`}>
                  <span className="text-sm font-medium text-foreground">{copy.title}</span>
                  {copy.body && <span className="line-clamp-2 text-xs text-muted-foreground">{copy.body}</span>}
                  <span className="text-[10px] text-muted-foreground">
                    {formatDistanceToNowStrict(new Date(n.created_at))}  {ui("ago")} </span>
                </div>
              );
              return (
                <div key={n.id} className="border-b border-border/50 last:border-0 hover:bg-muted/50">
                  {n.link ? (
                    <Link to={n.link as string} onClick={() => markRead(n)} className="block">
                      {body}
                    </Link>
                  ) : (
                    <button onClick={() => markRead(n)} className="block w-full">
                      {body}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
