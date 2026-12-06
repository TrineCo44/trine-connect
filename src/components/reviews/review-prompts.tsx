import { useUi } from "@/i18n/ui";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { myPendingReviews, submitReview } from "@/lib/profiles.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { StarInput } from "@/components/reviews/star-rating";
import { Star } from "lucide-react";
import { toast } from "sonner";

export function ReviewPrompts() {
  const ui = useUi();
  const qc = useQueryClient();
  const listFn = useServerFn(myPendingReviews);
  const submitFn = useServerFn(submitReview);
  const { data } = useQuery({ queryKey: ["pending-reviews"], queryFn: () => listFn() });
  const [open, setOpen] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  const mut = useMutation({
    mutationFn: (contractId: string) => submitFn({ data: { contract_id: contractId, rating, comment: comment || null } }),
    onSuccess: () => {
      toast.success(ui("Review submitted — thanks!"));
      setOpen(null); setComment(""); setRating(0);
      qc.invalidateQueries({ queryKey: ["pending-reviews"] });
      qc.invalidateQueries({ queryKey: ["freelancers"] });
      qc.invalidateQueries({ queryKey: ["freelancer-public"] });
      qc.invalidateQueries({ queryKey: ["client-public"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e: any) => toast.error(e?.message ?? ui("Could not submit review")),
  });

  if (!data?.length) return null;

  return (
    <Card className="border-primary/30 bg-primary/5 p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        <Star className="h-4 w-4 fill-current text-primary" />  {ui("Leave a review")} </h2>
      <p className="mt-1 text-sm text-muted-foreground">
         {ui("Payment was released on these projects. Rate the person you worked with — clients rate freelancers, freelancers rate clients.")} </p>
      <ul className="mt-4 space-y-3">
        {data.map((r) => (
          <li key={r.contract_id} className="rounded-lg border border-border/60 bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">{r.job_title}</div>
                <div className="text-xs text-muted-foreground">
                  {r.role === "client" ? ui("Client") : ui("Freelancer")}: {r.freelancer?.display_name ?? "—"} · {r.currency} {r.total_amount}
                </div>
              </div>
              <Button size="sm" variant={open === r.contract_id ? "secondary" : "default"}
                onClick={() => {
                  if (open === r.contract_id) setOpen(null);
                  else { setRating(0); setComment(""); setOpen(r.contract_id); }
                }}>
                {open === r.contract_id ? ui("Cancel") : ui("Write review")}
              </Button>
            </div>
            {open === r.contract_id && (
              <div className="mt-4 space-y-3 border-t border-border/60 pt-4">
                <div>
                  <Label>{ui("Rating")}</Label>
                  <div className="mt-1.5"><StarInput value={rating} onChange={setRating} /></div>
                </div>
                <div>
                  <Label>{ui("Comment")}</Label>
                  <Textarea className="mt-1.5" rows={3} maxLength={1000} value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={r.role === "client" ? ui("Were requirements clear? Was payment prompt? How was communication?") : ui("How was the quality, speed and communication?")} />
                </div>
                <Button disabled={mut.isPending || rating < 1} onClick={() => mut.mutate(r.contract_id)}>
                  {mut.isPending ? ui("Submitting…") : ui("Submit review")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
