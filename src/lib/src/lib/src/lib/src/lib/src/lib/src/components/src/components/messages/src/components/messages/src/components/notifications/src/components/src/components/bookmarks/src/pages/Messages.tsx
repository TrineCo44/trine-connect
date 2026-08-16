// src/pages/Messages.tsx
// Note: getConversationsForUser is a helper you'll need to implement
// based on your exact schema (grouping messages by job_id + other
// participant). A reference implementation is sketched at the bottom
// of this file as getConversationsForUser().
import { useEffect, useState } from "react";
import { ConversationList } from "@/components/messages/ConversationList";
import { MessageThread } from "@/components/messages/MessageThread";
import { Conversation } from "@/lib/messages";
import { supabase } from "@/integrations/supabase/client";

// Adjust this to however you get the logged-in user elsewhere in the app
// (e.g. a useAuth() hook, or supabase.auth.getUser())
function useCurrentUserId(): string | null {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);
  return userId;
}

export default function MessagesPage() {
  const currentUserId = useCurrentUserId();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUserId) return;
    getConversationsForUser(currentUserId).then((convos) => {
      setConversations(convos);
      if (convos.length > 0 && !activeJobId) setActiveJobId(convos[0].jobId);
    });
  }, [currentUserId]);

  const activeConversation = conversations.find((c) => c.jobId === activeJobId);

  if (!currentUserId) return null;

  return (
    <div className="mx-auto grid h-[calc(100vh-64px)] max-w-5xl grid-cols-1 gap-0 overflow-hidden rounded-lg border border-border md:grid-cols-3">
      <div className="border-border md:col-span-1 md:border-r overflow-y-auto">
        <ConversationList
          conversations={conversations}
          activeJobId={activeJobId}
          onSelect={setActiveJobId}
        />
      </div>
      <div className="md:col-span-2">
        {activeConversation ? (
          <MessageThread
            jobId={activeConversation.jobId}
            currentUserId={currentUserId}
            otherUserId={activeConversation.otherUserId}
            otherUserName={activeConversation.otherUserName}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Select a conversation to start messaging.
          </div>
        )}
      </div>
    </div>
  );
}

// Reference implementation — groups messages into one row per job/other-user pair.
// You'll likely want to move this into src/lib/messages.ts once wired up,
// and may want to join against your users/profiles table to get real names
// instead of the placeholder below.
async function getConversationsForUser(userId: string): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  const map = new Map<string, Conversation>();
  for (const m of data as any[]) {
    const otherUserId = m.sender_id === userId ? m.recipient_id : m.sender_id;
    const key = `${m.job_id}-${otherUserId}`;
    if (!map.has(key)) {
      map.set(key, {
        jobId: m.job_id,
        otherUserId,
        otherUserName: "User", // TODO: join against your profiles table for the real name
        lastMessage: m.content,
        lastMessageAt: m.created_at,
        unreadCount: m.recipient_id === userId && !m.read ? 1 : 0,
      });
    } else if (m.recipient_id === userId && !m.read) {
      map.get(key)!.unreadCount += 1;
    }
  }
  return Array.from(map.values());
}
