import { appLocale } from "@/i18n/dates";
import { useUi } from "@/i18n/ui";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { getJob, submitProposal } from "@/lib/marketplace.functions";
import { getOrCreateThread } from "@/lib/messaging.functions";
import { useAuth } from "@/hooks/use-auth";
import { ReportButton } from "@/components/reports/report-button";
import { JobFreelancerMatches } from "@/components/jobs/job-freelancer-matches";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { MessageCircle, Calendar, Coins, MapPin, BadgeCheck } from "lucide-react";

export const Route = createFileRoute("/jobs/$jobId")({
  head: () => ({ meta: [{"title": "Job details — Trine"}, {"name": "description", "content": "View freelance project details and submit your proposal on Trine."}, {"property": "og:title", "content": "Job details — Trine"}, {"property": "og:description", "content": "View freelance project details and submit your proposal on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: JobDetail,
});

function JobDetail() {
  const ui = useUi();
  const { jobId } = Route.useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fn = useServerFn(getJob);
  const submit = useServerFn(submitProposal);
  const threadFn = useServerFn(getOrCreateThread);

  const { data: job, isLoading } = useQuery({
    queryKey: ["job", jobId],
    queryFn: () => fn({ data: { id: jobId } }),
  });

  const [open, setOpen] = useState(false);
  const [cover, setCover] = useState("");
  const [bid, setBid] = useState<number>(0);
  const [days, setDays] = useState<number>(7);

  const mut = useMutation({
    mutationFn: async () => submit({ data: { job_id: jobId, cover_letter: cover, bid_amount: bid, currency: job!.currency as any, delivery_days: days } }),
    onSuccess: () => { toast.success(t("proposal.success")); setOpen(false); qc.invalidateQueries({ queryKey: ["job", jobId] }); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });

  async function handleMessage() {
    if (!user) { navigate({ to: "/auth" }); return; }
    if (!job) return;
    const { id } = await threadFn({ data: { other_user_id: job.client_id, job_id: job.id } });
    navigate({ to: "/messages/$threadId", params: { threadId: id } });
  }

  if (isLoading) return <div className="mx-auto max-w-4xl p-10 text-muted-foreground">{t("common.loading")}</div>;
  if (!job) return <div className="mx-auto max-w-4xl p-10">{t("common.notFound")}</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/jobs" className="hover:text-foreground">{t("jobs.title")}</Link> ·
        <Badge variant="secondary">{ui(job.category)}</Badge>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{job.title}</h1>
        {user && user.id !== job.client_id && <ReportButton jobId={job.id} />}
      </div>


      <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Coins className="h-4 w-4" /> {job.currency} {job.budget_min}–{job.budget_max}{job.budget_type === "hourly" && " /hr"}</span>
        {job.deadline && <span className="inline-flex items-center gap-1"><Calendar className="h-4 w-4" /> {new Date(job.deadline).toLocaleDateString(appLocale())}</span>}
        {job.client?.country && <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> {job.client.country}</span>}
      </div>

      {(job.company_name || job.company_description || job.company_website || job.company_size) && (
        <Card className="mt-6 p-5">
          <h2 className="font-display text-lg font-semibold">{ui("About the company")}</h2>
          {job.company_name && <p className="mt-2 font-medium">{job.company_name}</p>}
          {job.company_size && <p className="mt-1 text-sm text-muted-foreground">{job.company_size}</p>}
          {job.company_description && <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{job.company_description}</p>}
          {job.company_website && (
            <a href={job.company_website} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-medium text-primary underline underline-offset-4">
              {ui("Visit company website")}
            </a>
          )}
        </Card>
      )}

      <Card className="mt-6 p-6">
        <h2 className="font-display text-lg font-semibold">{ui("Description")}</h2>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">{job.description}</p>
        {job.attachments?.length > 0 && <div className="mt-6 border-t border-border/60 pt-5"><h3 className="font-semibold">{ui("Reference images and files")}</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{job.attachments.map((file: any) => <a key={file.path} href={file.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg border border-border/70 p-3 text-sm hover:border-primary">{file.content_type?.startsWith("image/") ? <img src={file.url} alt={file.name} className="h-16 w-16 rounded object-cover"/> : <div className="flex h-16 w-16 items-center justify-center rounded bg-muted"><span className="text-xs font-bold">PDF</span></div>}<span className="min-w-0 truncate">{file.name}</span></a>)}</div></div>}
        {job.skills_required?.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            {job.skills_required.map((s: string) => (
              <span key={s} className="rounded-full bg-accent px-3 py-1 text-xs text-accent-foreground">{s}</span>
            ))}
          </div>
        )}
      </Card>

      {user?.id === job.client_id && <JobFreelancerMatches jobId={job.id} />}

      <Card className="mt-4 flex items-center justify-between gap-4 p-5">
        <div>
          <div className="text-xs text-muted-foreground">{t("jobs.postedBy", { name: "" })}</div>
          <div className="flex items-center gap-2 font-semibold">
            {job.client?.display_name}
            {job.client?.verification === "verified" && <BadgeCheck className="h-4 w-4 text-primary" />}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleMessage}>
            <MessageCircle className="me-2 h-4 w-4" />  {ui("Message")} </Button>
          {user && user.id !== job.client_id && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button className="shadow-soft">{t("jobs.applyCta")}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{t("proposal.title")}</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="cover">{t("proposal.coverLetter")}</Label>
                    <Textarea id="cover" rows={6} value={cover} onChange={(e) => setCover(e.target.value)} placeholder={t("proposal.coverLetterPh")} className="mt-1.5" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="bid">{t("proposal.bidAmount")} ({job.currency})</Label>
                      <Input id="bid" type="number" min={1} value={bid || ""} onChange={(e) => setBid(Number(e.target.value))} className="mt-1.5" />
                    </div>
                    <div>
                      <Label htmlFor="days">{t("proposal.deliveryDays")}</Label>
                      <Input id="days" type="number" min={1} value={days} onChange={(e) => setDays(Number(e.target.value))} className="mt-1.5" />
                    </div>
                  </div>
                  <Button className="w-full" disabled={mut.isPending || !cover || !bid} onClick={() => mut.mutate()}>
                    {mut.isPending ? t("proposal.submitting") : t("proposal.submit")}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
          {!user && (
            <Button asChild><Link to="/auth">{t("jobs.signInToApply")}</Link></Button>
          )}
        </div>
      </Card>
    </div>
  );
}
