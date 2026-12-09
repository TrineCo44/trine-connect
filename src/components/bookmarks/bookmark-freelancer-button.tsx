import { useUi } from "@/i18n/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export function BookmarkFreelancerButton({ freelancerId, className = "" }: { freelancerId: string; className?: string }) {
  const ui = useUi();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: saved = [] } = useQuery({
    queryKey: ["saved-freelancers", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("saved_freelancers").select("freelancer_id").eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((row) => row.freelancer_id);
    },
  });
  const isSaved = saved.includes(freelancerId);
  const mutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to save freelancers");
      if (isSaved) {
        const { error } = await supabase.from("saved_freelancers").delete().eq("user_id", user.id).eq("freelancer_id", freelancerId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("saved_freelancers").insert({ user_id: user.id, freelancer_id: freelancerId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(isSaved ? ui("Freelancer removed from saved list") : ui("Freelancer saved"));
      qc.invalidateQueries({ queryKey: ["saved-freelancers"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!user || user.id === freelancerId) return null;
  return (
    <button
      type="button"
      aria-label={isSaved ? ui("Remove freelancer from saved list") : ui("Save freelancer")}
      aria-pressed={isSaved}
      disabled={mutation.isPending}
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); mutation.mutate(); }}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background text-muted-foreground transition hover:border-primary/60 hover:text-primary disabled:opacity-50 ${className}`}
    >
      <Bookmark className={`h-4 w-4 ${isSaved ? "fill-primary text-primary" : ""}`} />
    </button>
  );
}
