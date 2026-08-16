// src/lib/notifications.ts
import { supabase } from "@/integrations/supabase/client";

export type NotificationType =
  | "new_proposal"
  | "proposal_accepted"
  | "new_message"
  | "milestone_funded"
  | "milestone_delivered"
  | "milestone_approved"
  | "milestone_released"
  | "dispute_raised"
  | "dispute_resolved";

export interface AppNotification {
  id: string;
  user_id: string;
  type: NotificationType;
  message: string;
  related_job_id: string | null;
  read: boolean;
  created_at: string;
}

// Fetch recent notifications for the current user
export async function getNotifications(userId: string, limit = 20): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data as AppNotification[];
}

export async function getUnreadCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("read", false);

  if (error) throw error;
  return count ?? 0;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("id", notificationId);

  if (error) throw error;
}

// Helper to create a notification — call this from wherever the
// triggering action happens (e.g. right after a proposal is accepted,
// or a milestone changes stage). This assumes notifications_insert_own
// policy is enabled, OR call this from a Supabase Edge Function with
// the service role key if you'd rather keep inserts server-side only.
export async function createNotification(
  userId: string,
  type: NotificationType,
  message: string,
  relatedJobId?: string
): Promise<void> {
  const { error } = await supabase
    .from("notifications")
    .insert({ user_id: userId, type, message, related_job_id: relatedJobId ?? null });

  if (error) throw error;
}

// Real-time subscription for new notifications
export function subscribeToNotifications(
  userId: string,
  onNew: (notification: AppNotification) => void
): () => void {
  const channel = supabase
    .channel(`notifications-${userId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
      (payload) => onNew(payload.new as AppNotification)
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
