import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTranslation } from "@/i18n/use-translation";
import { getPublicDesignContest, getDesignContest, submitDesignContestEntry, chooseDesignContestWinner, cancelDesignContest } from "@/lib/contests.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trophy, Clock, ExternalLink, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/contests/$contestId")({
  head: () => ({ meta: [
    { title: "Contest details — Trine" },
    { name: "description", content: "View the design brief, submit your work, and compete for a funded prize on Trine." },
    { property: "og:title", content: "Contest details — Trine" },
    { property: "og:description", content: "View the design brief, submit your work, and compete for a funded prize on Trine." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ContestDetailPage,
});

function ContestDetailPage() {
  const { contestId } = Route.useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const publicFn = useServerFn(getPublicDesignContest);
  const getFn = useServerFn(getDesignContest);
  const submitFn = useServerFn(submitDesignContestEntry);
  const chooseFn = useServerFn(chooseDesignContestWinner);
  const cancelFn = useServerFn(cancelDesignContest);
  const [form, setForm] = useState({ title: "", description: "", work_url: "" });
  const queryKey = ["design-contest", contestId];
  const { data: publicContest, isLoading: publicLoading, error: publicError } = useQuery({
    queryKey: ["public-design-contest", contestId],
    queryFn: () => publicFn({ data: { id: contestId } }),
  });
  const { data: privateContest, isLoading: privateLoading, error: privateError } = useQuery({
    queryKey,
    queryFn: () => getFn({ data: { id: contestId } }),
    enabled: !!user,
  });
  const contest = user
    ? privateContest
    : publicContest ? { ...publicContest, is_client: false, submissions: [] as any[] } : null;
  const isLoading = publicLoading || (!!user && privateLoading);
  const error = publicError || (user ? privateError : null);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey });
    await qc.invalidateQueries({ queryKey: ["open-contests"] });
  };
  const submit = useMutation({
    mutationFn: () => submitFn({ data: { contest_id: contestId, ...form } }),
    onSuccess: async () => { toast.success(t("contests.entrySubmitted")); setForm({ title: "", description: "", work_url: "" }); await refresh(); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });
  const choose = useMutation({
    mutationFn: (submissionId: string) => chooseFn({ data: { contest_id: contestId, submission_id: submissionId } }),
    onSuccess: async () => { toast.success(t("contests.winnerSelected")); await refresh(); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });
  const cancel = useMutation({
    mutationFn: () => cancelFn({ data: { contest_id: contestId } }),
    onSuccess: async () => { toast.success(t("contests.cancelled")); await refresh(); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });

  if (isLoading) return <div className="mx-auto max-w-4xl p-10 text-muted-foreground">{t("common.loading")}</div>;
  if (error || !contest) return <div className="mx-auto max-w-4xl p-10 text-muted-foreground">{t("common.notFound")}</div>;

  const isOpen = contest.status === "open";
  const acceptingEntries = isOpen && new Date(contest.deadline).getTime() > Date.now();
  const myEntry = contest.submissions?.find((s: any) => s.freelancer_id === user?.id);
  const isWinner = contest.submissions?.some((s: any) => s.status === "winner" && s.freelancer_id === user?.id);

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Link to="/contests" className="text-sm text-primary hover:underline">← {t("contests.backToContests")}</Link>
      <Card className="mt-5 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <Badge variant={acceptingEntries ? "secondary" : "outline"}>
              {acceptingEntries ? t("contests.status.open") : isOpen ? t("contests.entriesClosed") : t(`contests.status.${contest.status}`)}
            </Badge>
            <h1 className="font-display text-3xl font-bold">{contest.title}</h1>
            <p className="text-sm text-muted-foreground">{contest.category}</p>
          </div>
          <div className="rounded-xl bg-primary/5 px-5 py-3 text-end">
            <p className="text-xs text-muted-foreground">{t("contests.prize")}</p>
            <p className="font-display text-2xl font-bold text-primary">USD {Number(contest.prize_amount).toFixed(2)}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-4 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" />{t("contests.deadline", { date: new Date(contest.deadline).toLocaleString() })}</span>
          <span>{t("contests.fundedPrize")}</span>
        </div>
        <div className="mt-6 border-t border-border pt-5">
          <h2 className="font-semibold">{t("contests.briefTitle")}</h2>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-foreground/85">{contest.brief}</p>
        </div>
        {contest.is_client && isOpen && contest.submissions.length === 0 && (
          <div className="mt-6 border-t border-border pt-5">
            <Button variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{t("contests.cancelContest")}</Button>
            <p className="mt-2 text-xs text-muted-foreground">{t("contests.cancelHint")}</p>
          </div>
        )}
      </Card>

      {acceptingEntries && !user && (
        <Card className="mt-5 p-5 text-center">
          <p className="text-sm text-muted-foreground">{t("contests.signInToEnter")}</p>
          <Button asChild className="mt-3"><Link to="/auth">{t("nav.signIn")}</Link></Button>
        </Card>
      )}

      {acceptingEntries && user && !contest.is_client && (
        <Card className="mt-5 p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold">{t("contests.submitTitle")}</h2>
          {myEntry ? (
            <div className="mt-3 rounded-lg bg-accent/60 p-4 text-sm">
              <p className="font-semibold">{t("contests.alreadySubmitted")}</p>
              <p className="mt-1">{myEntry.title}</p>
              <a href={myEntry.work_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-primary underline">{t("contests.viewWork")} <ExternalLink className="h-3.5 w-3.5" /></a>
            </div>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted-foreground">{t("contests.submitHint")}</p>
              <div className="mt-4 space-y-3">
                <div><Label htmlFor="entry-title">{t("contests.entryTitle")}</Label><Input id="entry-title" className="mt-1.5" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div><Label htmlFor="entry-description">{t("contests.entryDescription")}</Label><Textarea id="entry-description" className="mt-1.5" rows={3} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div><Label htmlFor="entry-url">{t("contests.entryUrl")}</Label><Input id="entry-url" type="url" className="mt-1.5" placeholder="https://" value={form.work_url} onChange={(e) => setForm({ ...form, work_url: e.target.value })} /></div>
                <Button disabled={submit.isPending || form.title.trim().length < 3 || form.description.trim().length < 10 || !/^https?:\/\//i.test(form.work_url)} onClick={() => submit.mutate()}>{submit.isPending ? t("common.loading") : t("contests.submitEntry")}</Button>
              </div>
            </>
          )}
        </Card>
      )}

      <section className="mt-7">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{t("contests.entriesTitle")}</h2>
          <span className="text-sm text-muted-foreground">{contest.submissions.length}</span>
        </div>
        {!user ? (
          <Card className="p-7 text-center text-sm text-muted-foreground">{t("contests.signInToViewEntries")}</Card>
        ) : !contest.is_client && !contest.submissions.length ? (
          <Card className="p-7 text-center text-sm text-muted-foreground">{t("contests.noMyEntry")}</Card>
        ) : !contest.submissions.length ? (
          <Card className="p-7 text-center text-sm text-muted-foreground">{t("contests.noEntries")}</Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {contest.submissions.map((entry: any) => (
              <Card key={entry.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{entry.title}</h3>
                  {entry.status === "winner" && <Badge className="gap-1"><Trophy className="h-3 w-3" />{t("contests.winner")}</Badge>}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{t("contests.submittedBy", { name: entry.freelancer?.display_name ?? t("contests.freelancer") })}</p>
                <p className="mt-3 whitespace-pre-wrap text-sm text-foreground/80">{entry.description}</p>
                <a href={entry.work_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm text-primary underline">{t("contests.viewWork")} <ExternalLink className="h-3.5 w-3.5" /></a>
                {contest.is_client && isOpen && (
                  <Button className="mt-4 w-full" disabled={choose.isPending} onClick={() => choose.mutate(entry.id)}>
                    <Trophy className="me-2 h-4 w-4" />{t("contests.chooseWinner")}
                  </Button>
                )}
                {entry.status === "winner" && <p className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary"><CheckCircle2 className="h-4 w-4" />{t("contests.prizeReleased")}</p>}
              </Card>
            ))}
          </div>
        )}
      </section>
      {isWinner && <Card className="mt-5 border-primary/30 bg-primary/5 p-5 text-sm font-semibold text-primary">{t("contests.youWon")}</Card>}
    </main>
  );
}
