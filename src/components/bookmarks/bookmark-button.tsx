import { useUi } from "@/i18n/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export function BookmarkButton({ jobId, className = "" }: { jobId: string; className?: string }) {
  const ui = useUi();
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: saved } = useQuery({
    queryKey: ["saved-jobs", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("saved_jobs").select("job_id").eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((r) => r.job_id);
    },
  });

  const isSaved = !!saved?.includes(jobId);

  const toggle = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to save jobs");
      if (isSaved) {
        const { error } = await supabase.from("saved_jobs").delete().eq("user_id", user.id).eq("job_id", jobId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("saved_jobs").insert({ user_id: user.id, job_id: jobId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(isSaved ? ui("Removed from saved jobs") : ui("Job saved"));
      qc.invalidateQueries({ queryKey: ["saved-jobs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!user) return null;

  return (
    <button
      type="button"
      aria-label={isSaved ? ui("Remove from saved jobs") : ui("Save job")}
      aria-pressed={isSaved}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle.mutate();
      }}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-background/70 text-muted-foreground transition hover:border-primary/60 hover:text-primary ${className}`}
    >
      <Bookmark className={`h-4 w-4 ${isSaved ? "fill-primary text-primary" : ""}`} />
    </button>
  );
}
