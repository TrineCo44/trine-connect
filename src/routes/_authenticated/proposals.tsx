import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { myReceivedProposals, myProposals, acceptProposal, updateMyProposal } from "@/lib/marketplace.functions";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Star, ShieldCheck, Clock, Inbox } from "lucide-react";
import { formatDistanceToNowStrict } from "@/i18n/dates";

export const Route = createFileRoute("/_authenticated/proposals")({
  head: () => ({
    meta: [
      { title: "Proposals — Trine" },
      { name: "description", content: "Review proposals on your jobs and track the bids you've submitted on Trine." },
      { property: "og:title", content: "Proposals — Trine" },
      { property: "og:description", content: "Review proposals on your jobs and track the bids you've submitted on Trine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProposalsPage,
});

const statusTone: Record<string, string> = {
  pending: "bg-muted text-muted-foreground",
  shortlisted: "bg-primary/15 text-primary",
  accepted: "bg-primary/20 text-primary",
  declined: "bg-destructive/15 text-destructive",
  withdrawn: "bg-muted text-muted-foreground",
};

function ProposalsPage() {
  const ui = useUi();
  const { user } = useAuth();
  const qc = useQueryClient();
  const receivedFn = useServerFn(myReceivedProposals);
  const mineFn = useServerFn(myProposals);
  const acceptFn = useServerFn(acceptProposal);
  const updateFn = useServerFn(updateMyProposal);

  const { data: received, isLoading: loadingReceived } = useQuery({
    queryKey: ["received-proposals"], queryFn: () => receivedFn(), enabled: !!user,
  });
  const { data: mine, isLoading: loadingMine } = useQuery({
    queryKey: ["my-proposals"], queryFn: () => mineFn(), enabled: !!user,
  });

  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ cover_letter: "", bid_amount: "", delivery_days: "" });
  const accept = useMutation({
    mutationFn: async (id: string) => { setAcceptingId(id); return acceptFn({ data: { proposal_id: id } }); },
    onSuccess: () => {
      toast.success(ui("Proposal accepted — contract created"));
      qc.invalidateQueries({ queryKey: ["received-proposals"] });
      qc.invalidateQueries({ queryKey: ["my-jobs"] });
    },
    onError: (e: any) => toast.error(e?.message ?? ui("Something went wrong")),
    onSettled: () => setAcceptingId(null),
  });

  const updateProposal = useMutation({
    mutationFn: () => {
      if (!editingId) throw new Error("Choose a proposal to edit.");
      return updateFn({ data: {
        proposal_id: editingId,
        cover_letter: editDraft.cover_letter,
        bid_amount: Number(editDraft.bid_amount),
        delivery_days: Number(editDraft.delivery_days),
      } });
    },
    onSuccess: () => {
      toast.success(ui("Proposal updated successfully."));
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ["my-proposals"] });
    },
    onError: (e: any) => toast.error(e?.message ?? ui("Something went wrong")),
  });

  const totalReceived = (received ?? []).reduce((n, j: any) => n + j.proposals.length, 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="rounded-[2rem] border border-primary/15 bg-gradient-to-br from-card via-card to-accent/60 p-6 shadow-soft sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary/70">TRINE MARKETPLACE</p><h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">{ui("Proposals")}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{ui("Bids received on your jobs, and the proposals you've sent.")}</p></div>

      <Tabs defaultValue="received" className="mt-7 rounded-3xl border border-border/60 bg-card/60 p-3 shadow-soft sm:p-5">
        <TabsList className="grid h-auto w-full grid-cols-2 rounded-xl bg-muted/70 p-1">
          <TabsTrigger className="rounded-lg py-2.5" value="received">{ui("Received (")}{totalReceived})</TabsTrigger>
          <TabsTrigger className="rounded-lg py-2.5" value="sent">{ui("Sent (")}{mine?.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="received" className="mt-5 space-y-5">
          {loadingReceived ? (
            <Card className="h-40 animate-pulse bg-muted/40" />
          ) : !received?.length ? (
            <EmptyState label={ui("You haven't posted any jobs yet.")} cta={{ to: "/jobs/new", label: ui("Post a job") }} />
          ) : (
            received.map((job: any) => (
              <Card key={job.id} className="overflow-hidden rounded-2xl border-border/70 bg-card/90 shadow-soft">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
                  <div className="min-w-0">
                    <Link to="/jobs/$jobId" params={{ jobId: job.id }} className="font-display text-lg font-semibold hover:text-primary">
                      {job.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {job.currency} {job.budget_min}–{job.budget_max} · {job.proposals.length}  {ui("proposal(s)")} </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0 capitalize">{job.status.replace("_", " ")}</Badge>
                </div>

                {!job.proposals.length ? (
                  <p className="px-5 py-6 text-sm text-muted-foreground">{ui("No proposals yet.")}</p>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {job.proposals.map((p: any) => {
                      const trust = p.freelancer?.trust_score ?? 50;
                      const rating = p.stats?.rating_count ? Number(p.stats.rating_avg).toFixed(1) : "—";
                      return (
                        <li key={p.id} className="px-5 py-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 font-semibold">
                                {p.freelancer?.display_name ?? ui("Freelancer")}
                                {p.freelancer?.id_verified && <ShieldCheck className="h-4 w-4 text-primary" />}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1">
                                  <Star className="h-3 w-3 fill-primary text-primary" /> {rating}
                                  {p.stats?.rating_count ? ` (${p.stats.rating_count})` : ""}
                                </span>
                                <span>{ui("Trust")} {trust}/100</span>
                                <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {p.delivery_days}  {ui("days")}</span>
                                <span>{formatDistanceToNowStrict(new Date(p.created_at))}  {ui("ago")}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="text-end">
                                <div className="font-display text-lg font-bold text-primary">{p.currency} {p.bid_amount}</div>
                                <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] capitalize ${statusTone[p.status] ?? ""}`}>{ui(p.status)}</span>
                              </div>
                              {p.status === "pending" && job.status === "open" && (
                                <Button size="sm" className="shadow-soft" disabled={accept.isPending && acceptingId === p.id} onClick={() => accept.mutate(p.id)}>
                                  {accept.isPending && acceptingId === p.id ? "Accepting…" : ui("Accept")}
                                </Button>
                              )}
                            </div>
                          </div>
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/80">{p.cover_letter}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="sent" className="mt-5 space-y-3">
          {loadingMine ? (
            <Card className="h-32 animate-pulse bg-muted/40" />
          ) : !mine?.length ? (
            <EmptyState label={ui("You haven't submitted any proposals yet.")} cta={{ to: "/jobs", label: ui("Browse jobs") }} />
          ) : (
            mine.map((p: any) => (
              <Card key={p.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link to="/jobs/$jobId" params={{ jobId: p.job_id }} className="font-display font-semibold hover:text-primary">
                      {p.job?.title ?? ui("Job")}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {p.delivery_days}  {ui("days")}</span>
                      <span>{formatDistanceToNowStrict(new Date(p.created_at))}  {ui("ago")}</span>
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="font-display text-lg font-bold text-primary">{p.currency} {p.bid_amount}</div>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] capitalize ${statusTone[p.status] ?? ""}`}>{ui(p.status)}</span>
                  </div>
                </div>
                {p.status === "pending" && p.job?.status === "open" && (
                  <div className="flex justify-end">
                    <Button size="sm" variant="outline" onClick={() => {
                      setEditingId(editingId === p.id ? null : p.id);
                      setEditDraft({ cover_letter: p.cover_letter ?? "", bid_amount: String(p.bid_amount), delivery_days: String(p.delivery_days) });
                    }}>{editingId === p.id ? ui("Cancel edit") : ui("Edit proposal")}</Button>
                  </div>
                )}
                {editingId === p.id && (
                  <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-4">
                    <label className="block space-y-1 text-sm font-medium">{ui("Cover letter")}
                      <Textarea value={editDraft.cover_letter} maxLength={4000} onChange={(e) => setEditDraft(v => ({ ...v, cover_letter: e.target.value }))} rows={5} />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-1 text-sm font-medium">{ui("Your bid")} ({p.currency})
                        <Input type="number" min="1" step="0.01" value={editDraft.bid_amount} onChange={(e) => setEditDraft(v => ({ ...v, bid_amount: e.target.value }))} />
                      </label>
                      <label className="block space-y-1 text-sm font-medium">{ui("Delivery time (days)")}
                        <Input type="number" min="1" max="365" step="1" value={editDraft.delivery_days} onChange={(e) => setEditDraft(v => ({ ...v, delivery_days: e.target.value }))} />
                      </label>
                    </div>
                    <div className="flex justify-end">
                      <Button size="sm" disabled={updateProposal.isPending || editDraft.cover_letter.trim().length < 20 || Number(editDraft.bid_amount) < 1 || !Number.isInteger(Number(editDraft.delivery_days)) || Number(editDraft.delivery_days) < 1 || Number(editDraft.delivery_days) > 365} onClick={() => updateProposal.mutate()}>
                        {updateProposal.isPending ? ui("Saving...") : ui("Save changes")}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyState({ label, cta }: { label: string; cta: { to: string; label: string } }) {
  const ui = useUi();
  return (
    <Card className="flex flex-col items-center gap-3 p-12 text-center">
      <Inbox className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{label}</p>
      <Button asChild variant="outline"><Link to={cta.to as any}>{cta.label}</Link></Button>
    </Card>
  );
}
