// src/lib/messages.ts
// Adjust the import path below to match wherever your Supabase client lives
// (commonly src/integrations/supabase/client.ts in Lovable projects)
import { supabase } from "@/integrations/supabase/client";

export interface Message {
  id: string;
  job_id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  read: boolean;
  created_at: string;
}

export interface Conversation {
  jobId: string;
  otherUserId: string;
  otherUserName: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

// Fetch all messages for a given job (a single conversation thread)
export async function getMessagesForJob(jobId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("job_id", jobId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data as Message[];
}

// Send a message
export async function sendMessage(
  jobId: string,
  senderId: string,
  recipientId: string,
  content: string
): Promise<Message> {
  const { data, error } = await supabase
    .from("messages")
    .insert({ job_id: jobId, sender_id: senderId, recipient_id: recipientId, content })
    .select()
    .single();

  if (error) throw error;
  return data as Message;
}

// Mark all messages in a job thread as read for the current user
export async function markThreadRead(jobId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from("messages")
    .update({ read: true })
    .eq("job_id", jobId)
    .eq("recipient_id", userId)
    .eq("read", false);

  if (error) throw error;
}

// Subscribe to new messages in real time for a job thread.
// Call the returned unsubscribe function on component unmount.
export function subscribeToJobMessages(
  jobId: string,
  onNewMessage: (message: Message) => void
): () => void {
  const channel = supabase
    .channel(`messages-job-${jobId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages", filter: `job_id=eq.${jobId}` },
      (payload) => onNewMessage(payload.new as Message)
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
