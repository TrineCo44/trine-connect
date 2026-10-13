import { ui } from "@/i18n/ui";
import { appLocale } from "@/i18n/dates";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface PresenceState {
  isOnline: boolean;
  isTyping: boolean;
  lastSeenAt: string | null;
}

/**
 * Tracks and broadcasts presence for one chat thread using Supabase Realtime Presence.
 */
export function useChatPresence(
  conversationId: string,
  currentUserId: string | undefined,
  otherUserId: string | undefined,
): { theirStatus: PresenceState; broadcastTyping: () => void } {
  const [theirStatus, setTheirStatus] = useState<PresenceState>({
    isOnline: false,
    isTyping: false,
    lastSeenAt: null,
  });

  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const currentUserIdRef = useRef(currentUserId);
  currentUserIdRef.current = currentUserId;

  useEffect(() => {
    if (!conversationId || !currentUserId || !otherUserId) return;

    const channel = supabase.channel(`chat-presence:${conversationId}`, {
      config: { presence: { key: currentUserId } },
    });
    channelRef.current = channel;

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, Array<{ online_at?: string }>>;
        const theirPresence = state[otherUserId]?.[0];
        setTheirStatus((prev) => ({
          ...prev,
          isOnline: !!theirPresence,
          lastSeenAt: theirPresence ? null : prev.lastSeenAt,
        }));
      })
      .on("presence", { event: "leave" }, ({ key, leftPresences }) => {
        if (key !== otherUserId) return;
        const left = leftPresences[0] as { online_at?: string } | undefined;
        setTheirStatus((prev) => ({
          ...prev,
          isOnline: false,
          lastSeenAt: left?.online_at ?? new Date().toISOString(),
        }));
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload?.userId !== otherUserId) return;
        setTheirStatus((prev) => ({ ...prev, isTyping: true }));
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          setTheirStatus((prev) => ({ ...prev, isTyping: false }));
        }, 3000);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ online_at: new Date().toISOString() });
        }
      });

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [conversationId, currentUserId, otherUserId]);

  const broadcastTyping = () => {
    const userId = currentUserIdRef.current;
    if (!userId) return;
    channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { userId },
    });
  };

  return { theirStatus, broadcastTyping };
}

export function formatLastSeen(isoTimestamp: string | null): string {
  if (!isoTimestamp) return "";
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return ui("Active just now");
  if (diffMin < 60) return ui("Active {{count}}m ago", { count: diffMin });
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return ui("Active {{count}}h ago", { count: diffHr });
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return ui("Active {{count}}d ago", { count: diffDay });
  return ui("Last seen {{date}}", { date: new Date(isoTimestamp).toLocaleDateString(appLocale()) });
}
