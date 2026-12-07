import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useTranslation } from "@/i18n/use-translation";
import { listOpenContests, createDesignContest } from "@/lib/contests.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trophy, Clock, Users, PlusCircle } from "lucide-react";

export const Route = createFileRoute("/contests/")({
  head: () => ({ meta: [
    { title: "Design Contests — Trine" },
    { name: "description", content: "Compete for funded design prizes. Submit your best work and let clients choose a winner." },
    { property: "og:title", content: "Design Contests — Trine" },
    { property: "og:description", content: "Compete for funded design prizes. Submit your best work and let clients choose a winner." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ContestsPage,
});

function localDateTime(daysAhead = 7) {
  const date = new Date(Date.now() + daysAhead * 86400000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function ContestsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const listFn = useServerFn(listOpenContests);
  const createFn = useServerFn(createDesignContest);
  const { data: contests = [], isLoading, error } = useQuery({
    queryKey: ["open-contests"],
    queryFn: () => listFn(),
  });
  const [form, setForm] = useState({
    title: "", brief: "", category: "Logo & Brand Design", prize_amount: "50", deadline: localDateTime(),
  });
  const prizeAmount = Number(form.prize_amount) || 0;
  const clientFee = Math.round(prizeAmount * 0.05 * 100) / 100;
  const totalFunding = prizeAmount + clientFee;
  const create = useMutation({
    mutationFn: () => createFn({ data: {
      title: form.title, brief: form.brief, category: form.category,
      prize_amount: Number(form.prize_amount),
      deadline: new Date(form.deadline).toISOString(),
    } }),
    onSuccess: async ({ id }) => {
      toast.success(t("contests.created"));
      await qc.invalidateQueries({ queryKey: ["open-contests"] });
      navigate({ to: "/contests/$contestId", params: { contestId: id } });
    },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="secondary" className="mb-3"><Trophy className="me-1 h-3.5 w-3.5" />{t("contests.eyebrow")}</Badge>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("contests.title")}</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">{t("contests.subtitle")}</p>
        </div>
        <a href="#create-contest" className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-soft">
          <PlusCircle className="me-2 h-4 w-4" />{t("contests.postContest")}
        </a>
      </div>

      <Card id="create-contest" className="mb-8 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold">{t("contests.createTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("contests.createHint")}</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="contest-title">{t("contests.fieldTitle")}</Label>
            <Input id="contest-title" className="mt-1.5" maxLength={140} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t("contests.titlePlaceholder")} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="contest-brief">{t("contests.fieldBrief")}</Label>
            <Textarea id="contest-brief" className="mt-1.5" rows={5} maxLength={5000} value={form.brief} onChange={(e) => setForm({ ...form, brief: e.target.value })} placeholder={t("contests.briefPlaceholder")} />
          </div>
          <div>
            <Label htmlFor="contest-category">{t("contests.fieldCategory")}</Label>
            <Input id="contest-category" className="mt-1.5" maxLength={100} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="contest-prize">{t("contests.fieldPrize")}</Label>
            <Input id="contest-prize" type="number" min={5} max={100000} step="0.01" className="mt-1.5" value={form.prize_amount} onChange={(e) => setForm({ ...form, prize_amount: e.target.value })} />
            <p className="mt-1 text-xs text-muted-foreground">{t("contests.prizeHint")}</p>
            <p className="mt-1 text-xs font-medium text-foreground">{t("contests.fundingBreakdown", { prize: prizeAmount.toFixed(2), fee: clientFee.toFixed(2), total: totalFunding.toFixed(2) })}</p>
          </div>
          <div>
            <Label htmlFor="contest-deadline">{t("contests.fieldDeadline")}</Label>
            <Input id="contest-deadline" type="datetime-local" className="mt-1.5" value={form.deadline} min={localDateTime(0)} max={localDateTime(90)} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button disabled={!user || create.isPending || form.title.trim().length < 5 || form.brief.trim().length < 30 || Number(form.prize_amount) < 5 || Number(form.prize_amount) > 100000 || !form.deadline} onClick={() => create.mutate()}>
            {create.isPending ? t("common.loading") : t("contests.fundAndPublish")}
          </Button>
          {!user && <Link className="text-sm text-primary underline" to="/auth">{t("contests.signInToPost")}</Link>}
          <span className="text-xs text-muted-foreground">{t("contests.feeNote")}</span>
        </div>
      </Card>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold">{t("contests.openTitle")}</h2>
        <span className="text-sm text-muted-foreground">{contests.length}</span>
      </div>
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">{[1,2,3,4].map((n) => <Card key={n} className="h-44 animate-pulse bg-muted/50" />)}</div>
      ) : error ? (
        <Card className="p-6 text-sm text-destructive">{t("common.error")}</Card>
      ) : !contests.length ? (
        <Card className="p-10 text-center text-muted-foreground">{t("contests.empty")}</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {contests.map((contest: any) => (
            <Link key={contest.id} to="/contests/$contestId" params={{ contestId: contest.id }} className="group">
              <Card className="h-full p-5 transition-all hover:-translate-y-0.5 hover:shadow-elevated">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap gap-2"><Badge variant="secondary">{contest.category}</Badge><Badge variant={contest.status === "awarded" ? "default" : "outline"}>{contest.status === "awarded" ? t("contests.status.awarded") : contest.entries_closed ? t("contests.entriesClosed") : t("contests.status.open")}</Badge></div>
                  <span className="font-display text-xl font-bold text-primary">USD {Number(contest.prize_amount).toFixed(2)}</span>
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold group-hover:text-primary">{contest.title}</h3>
                <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{contest.brief}</p>
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{t("contests.entries", { count: contest.submission_count })}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{t("contests.deadline", { date: new Date(contest.deadline).toLocaleString() })}</span>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{t("contests.postedBy", { name: contest.client?.display_name ?? t("contests.client") })}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
