import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { getMyProfile, myJobs, myProposals, addRole } from "@/lib/marketplace.functions";
import { listMyContracts, getMyWallet } from "@/lib/contracts.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Plus, Wallet, ArrowUpRight, ArrowDownLeft, Receipt, CheckCircle2, Circle,
  Briefcase, FileText, Handshake, MessageSquare, TrendingUp,
} from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { useMemo } from "react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { t } = useTranslation();
  const profileFn = useServerFn(getMyProfile);
  const jobsFn = useServerFn(myJobs);
  const propsFn = useServerFn(myProposals);
  const contractsFn = useServerFn(listMyContracts);
  const walletFn = useServerFn(getMyWallet);

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => profileFn() });
  const isClient = me?.roles?.includes("client");
  const isFreelancer = me?.roles?.includes("freelancer");
  const isNew = me && me.roles.length === 0;

  const { data: jobs } = useQuery({ queryKey: ["my-jobs"], queryFn: () => jobsFn(), enabled: !!isClient });
  const { data: proposals } = useQuery({ queryKey: ["my-proposals"], queryFn: () => propsFn(), enabled: !!isFreelancer });
  const { data: contracts } = useQuery({ queryKey: ["my-contracts"], queryFn: () => contractsFn() });
  const { data: wallet } = useQuery({ queryKey: ["my-wallet"], queryFn: () => walletFn() });

  const feed = useMemo(() => buildFeed({ jobs, proposals, contracts, txs: wallet?.transactions }), [jobs, proposals, contracts, wallet]);
  const completion = useMemo(() => profileCompletion(me), [me]);
  const primary = wallet?.wallets?.[0];

  if (isNew) return <OnboardingCards />;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">
            {isClient ? t("dashboard.titleClient") : t("dashboard.titleFreelancer")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Your recent activity across Trine.</p>
        </div>
        {isClient && (
          <Button asChild className="shadow-soft"><Link to="/jobs/new"><Plus className="me-1 h-4 w-4" /> {t("dashboard.postAJob")}</Link></Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Activity feed */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Activity feed</h2>
            <Badge variant="secondary" className="text-[10px]">{feed.length}</Badge>
          </div>
          {feed.length === 0 ? (
            <Card className="p-10 text-center text-sm text-muted-foreground">
              Nothing to show yet. Post a job or send a proposal to get started.
            </Card>
          ) : (
            <div className="space-y-2">
              {feed.map((f) => (
                <Card key={f.key} className="flex items-start gap-3 p-4 transition hover:border-primary/40">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <f.icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="font-medium text-foreground">{f.title}</div>
                      <div className="text-xs text-muted-foreground">{formatDistanceToNowStrict(new Date(f.at), { addSuffix: true })}</div>
                    </div>
                    {f.subtitle && <div className="mt-0.5 truncate text-sm text-muted-foreground">{f.subtitle}</div>}
                    {f.href && (
                      <Link to={f.href as any} params={f.params as any} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                        View <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Right sidebar */}
        <aside className="space-y-4">
          {/* Profile completion */}
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold">Complete your profile</h3>
              <span className="text-sm font-bold text-primary tabular-nums">{completion.percent}%</span>
            </div>
            <Progress value={completion.percent} className="mt-3 h-2" />
            <ul className="mt-4 space-y-2">
              {completion.items.map((it) => (
                <li key={it.label} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    {it.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    <span className={it.done ? "text-muted-foreground line-through" : "text-foreground"}>{it.label}</span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-primary">+{it.pts}%</span>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" size="sm" className="mt-4 w-full">
              <Link to="/profile">Edit profile</Link>
            </Button>
          </Card>

          {/* Wallet summary */}
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-primary" />
              <h3 className="font-display font-semibold">Wallet balance</h3>
            </div>
            <div className="mt-3 font-display text-3xl font-bold tabular-nums">
              {Number(primary?.available ?? 0).toFixed(2)}
              <span className="ml-1 text-sm font-medium text-muted-foreground">{primary?.currency ?? "EGP"}</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              In escrow: {(wallet?.wallets ?? []).reduce((s, w) => s + Number(w.in_escrow), 0).toFixed(2)}
            </div>
            <Button asChild size="sm" className="mt-4 w-full shadow-soft">
              <Link to="/wallet"><Plus className="me-1 h-3.5 w-3.5" />Add funds</Link>
            </Button>
          </Card>

          {/* Quick links */}
          <Card className="p-5">
            <h3 className="font-display font-semibold">Quick actions</h3>
            <div className="mt-3 grid gap-1.5">
              <QuickLink to="/wallet" icon={Plus} label="Add funds" />
              <QuickLink to="/wallet" icon={ArrowDownLeft} label="Withdraw funds" />
              <QuickLink to="/wallet" icon={Receipt} label="Transaction history" />
              <QuickLink to="/tracker" icon={TrendingUp} label="Financial dashboard" />
            </div>
          </Card>

          {/* Stats mini */}
          <Card className="p-5">
            <h3 className="mb-3 font-display font-semibold">At a glance</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <MiniStat icon={Handshake} label={t("dashboard.activeContracts")} value={(contracts ?? []).filter((c) => c.status === "active").length} />
              <MiniStat icon={Briefcase} label={isClient ? "Jobs" : "Proposals"} value={(isClient ? jobs?.length : proposals?.length) ?? 0} />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function QuickLink({ to, icon: Icon, label }: { to: string; icon: any; label: string }) {
  return (
    <Link to={to as any} className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
      <span className="flex items-center gap-2"><Icon className="h-3.5 w-3.5 text-primary" />{label}</span>
      <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
    </Link>
  );
}

function MiniStat({ icon: Icon, label, value }: { icon: any; label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-sand/40 p-3">
      <div className="flex items-center justify-between text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="mt-1 font-display text-xl font-bold">{value}</div>
      <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}

type FeedItem = {
  key: string; icon: any; title: string; subtitle?: string; at: string;
  href?: string; params?: Record<string, string>;
};

function buildFeed({ jobs, proposals, contracts, txs }: any): FeedItem[] {
  const items: FeedItem[] = [];
  (jobs ?? []).slice(0, 10).forEach((j: any) => items.push({
    key: `job-${j.id}`, icon: Briefcase, title: `Job posted: ${j.title}`,
    subtitle: `${j.currency} ${j.budget_min}–${j.budget_max} · ${j.proposal_count ?? 0} proposals · ${j.status}`,
    at: j.created_at, href: "/jobs/$jobId", params: { jobId: j.id },
  }));
  (proposals ?? []).slice(0, 10).forEach((p: any) => items.push({
    key: `prop-${p.id}`, icon: FileText, title: `Proposal ${p.status}: ${p.job?.title ?? "job"}`,
    subtitle: `${p.currency} ${p.bid_amount} · ${p.delivery_days} days`, at: p.created_at,
  }));
  (contracts ?? []).slice(0, 10).forEach((c: any) => items.push({
    key: `ctr-${c.id}`, icon: Handshake, title: `Contract ${c.status}`,
    subtitle: c.title ?? undefined, at: c.created_at,
    href: "/contracts/$id", params: { id: c.id },
  }));
  (txs ?? []).slice(0, 10).forEach((t: any) => items.push({
    key: `tx-${t.id}`, icon: Receipt, title: `${t.kind ?? "Transaction"}`,
    subtitle: `${t.currency} ${Number(t.amount).toFixed(2)}`, at: t.created_at,
  }));
  return items.sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 15);
}

function profileCompletion(me: any) {
  const p = me?.profile ?? {};
  const f = me?.freelancer ?? null;
  const isFreelancer = me?.roles?.includes("freelancer");

  const base = [
    { label: "Add your display name", pts: 15, done: !!p.display_name },
    { label: "Add a professional headline", pts: 10, done: !!p.headline },
    { label: "Set your country", pts: 10, done: !!p.country },
    { label: "Verify your identity", pts: 20, done: !!p.id_verified },
  ];
  const freelancerItems = isFreelancer ? [
    { label: "Write your bio", pts: 15, done: !!f?.bio },
    { label: "Add skills", pts: 15, done: (f?.skills ?? []).length > 0 },
    { label: "Set hourly rate", pts: 8, done: !!f?.hourly_rate },
    { label: "Add portfolio links", pts: 7, done: (f?.portfolio_urls ?? []).length > 0 },
  ] : [
    { label: "Post your first job", pts: 30, done: false },
    { label: "Send your first message", pts: 15, done: false },
  ];
  const items = [...base, ...freelancerItems];
  const percent = Math.min(100, items.reduce((s, i) => s + (i.done ? i.pts : 0), 0));
  return { percent, items };
}

function OnboardingCards() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{t("onboarding.title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("onboarding.subtitle")}</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <RoleCard role="client" />
        <RoleCard role="freelancer" />
      </div>
    </div>
  );
}

function RoleCard({ role }: { role: "client" | "freelancer" }) {
  const { t } = useTranslation();
  const fn = useServerFn(addRole);
  const qc = useQueryClient();
  return (
    <Card className="cursor-pointer p-6 transition hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-elevated" onClick={async () => {
      await fn({ data: { role } }); qc.invalidateQueries({ queryKey: ["me"] });
    }}>
      <h3 className="font-display text-xl font-semibold">{t(`onboarding.${role}`)}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{t(`onboarding.${role}Desc`)}</p>
      <div className="mt-4 text-sm font-medium text-primary">{t("onboarding.continue")} →</div>
    </Card>
  );
}
