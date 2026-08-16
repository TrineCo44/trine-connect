// src/lib/bookmarks.ts
import { supabase } from "@/integrations/supabase/client";

export async function isBookmarked(userId: string, jobId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("bookmarks")
    .select("id")
    .eq("user_id", userId)
    .eq("job_id", jobId)
    .maybeSingle();

  if (error) throw error;
  return !!data;
}

export async function addBookmark(userId: string, jobId: string): Promise<void> {
  const { error } = await supabase.from("bookmarks").insert({ user_id: userId, job_id: jobId });
  if (error) throw error;
}

export async function removeBookmark(userId: string, jobId: string): Promise<void> {
  const { error } = await supabase
    .from("bookmarks")
    .delete()
    .eq("user_id", userId)
    .eq("job_id", jobId);
  if (error) throw error;
}

// Returns the user's bookmarked jobs, joined with job details.
// Adjust the select() string to match your actual jobs table columns.
export async function getBookmarkedJobs(userId: string) {
  const { data, error } = await supabase
    .from("bookmarks")
    .select("job_id, created_at, jobs(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}
