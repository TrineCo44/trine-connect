import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "@/i18n/use-translation";
import { getMyProfile, addRole } from "@/lib/marketplace.functions";
import { useAuth } from "@/hooks/use-auth";
import { getMyWallet } from "@/lib/contracts.functions";
import { listMyThreads } from "@/lib/messaging.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Plus, Wallet, CheckCircle2, ChevronDown, ChevronUp, Search, X, ShieldCheck, ArrowRight,
  BriefcaseBusiness, Compass, FileText, MessageCircle, UserRound,
} from "lucide-react";
import { formatDistanceToNowStrict } from "@/i18n/dates";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{"title": "Dashboard — Trine"}, {"name": "description", "content": "Your Trine account, announcements, messages and marketplace activity."}, {"property": "og:title", "content": "Dashboard — Trine"}, {"property": "og:description", "content": "Your Trine account, announcements, messages and marketplace activity."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: Dashboard,
});

/* ─────────────────────────────────  Root  ───────────────────────────────── */

function Dashboard() {
  const ui = useUi();
  const { t } = useTranslation();
  const profileFn = useServerFn(getMyProfile);
  const walletFn = useServerFn(getMyWallet);
  const threadsFn = useServerFn(listMyThreads);

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => profileFn() });
  const { data: wallet } = useQuery({ queryKey: ["my-wallet"], queryFn: () => walletFn() });
  const { data: threads } = useQuery({ queryKey: ["my-threads"], queryFn: () => threadsFn() });

  const isNew = me && me.roles.length === 0;
  const completion = useMemo(() => profileCompletion(me), [me]);
  const primary = wallet?.wallets?.[0];

  if (isNew) return <OnboardingCards />;

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
      <div className="mb-7 rounded-[2rem] border border-white/80 bg-white/75 px-6 py-7 shadow-[0_12px_36px_rgba(40,91,62,0.07)] backdrop-blur-xl sm:px-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          {me?.profile?.display_name
            ? ui("Welcome back, {{name}}", { name: me.profile.display_name })
            : ui("Welcome back")}
        </h1>
      </div>
      <PromptBanner completion={completion} idVerified={!!me?.profile?.id_verified} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,0.82fr)]">
        <section className="min-w-0 space-y-5">
          <div className="grid gap-4 min-[480px]:grid-cols-3">
            <Card className="rounded-[1.4rem] border-white/80 bg-white/90 p-5 shadow-[0_8px_28px_rgba(40,91,62,0.07)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-elevated">
              <div className="text-xs font-medium text-muted-foreground">{ui("Complete your profile")}</div>
              <div className="mt-1 font-display text-2xl font-bold text-primary tabular-nums">{completion.percent}%</div>
              <Progress value={completion.percent} className="mt-2 h-1.5" />
            </Card>
            <Card className="rounded-[1.4rem] border-white/80 bg-white/90 p-5 shadow-[0_8px_28px_rgba(40,91,62,0.07)]">
              <div className="text-xs font-medium text-muted-foreground">{ui("Messages")}</div>
              <div className="mt-1 font-display text-2xl font-bold text-primary tabular-nums">{threads?.length ?? 0}</div>
              <div className="mt-1 text-xs text-muted-foreground">{ui("Open inbox")}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-muted-foreground">{ui("In escrow")}</div>
              <div className="mt-1 font-display text-xl font-bold text-primary tabular-nums">
                {primary?.currency ?? "USD"} {Number(primary?.in_escrow ?? 0).toFixed(2)}
              </div>
            </Card>
          </div>

          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-primary sm:text-2xl">{ui("Quick actions")}</h2>
          </div>
          <QuickActions defaultRole={me?.roles?.includes("freelancer") && !me?.roles?.includes("client") ? "freelancer" : "client"} />
        </section>

        <aside className="min-w-0 space-y-4">
          <BalanceCard balance={Number(primary?.available ?? 0)} currency={primary?.currency ?? "USD"} />
          <SetupAccountCard completion={completion} />
          <TrustScoreCard score={Number((me?.profile as any)?.trust_score ?? 50)} />
          <MessagesPanel threads={threads ?? []} meId={me?.profile?.id} />
        </aside>
      </div>
    </div>
  );
}

/* ─────────────────────────────  Prompt banner  ───────────────────────────── */

function PromptBanner({ completion, idVerified }: { completion: ReturnType<typeof profileCompletion>; idVerified: boolean }) {
  const ui = useUi();
  // Pick a single most-relevant prompt.
  const prompt = useMemo(() => {
    if (!idVerified) {
      return {
        key: "verify-id",
        title: ui("Verify your ID to unlock payouts"),
        body: ui("Verify your identity before requesting a withdrawal."),
        cta: { label: ui("Verify now"), to: "/profile" },
      };
    }
    if (completion.percent < 100) {
      return {
        key: `complete-${completion.percent}`,
        title: ui("Complete your profile"),
        body: ui("You're {{percent}}% done. Finish setup to appear in search and win more work.", { percent: completion.percent }),
        cta: { label: ui("Continue"), to: "/profile" },
      };
    }
    return null;
  }, [idVerified, completion.percent, ui]);

  const storageKey = prompt ? `trine.banner.dismissed.${prompt.key}` : null;
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!storageKey) return;
    setDismissed(typeof window !== "undefined" && localStorage.getItem(storageKey) === "1");
  }, [storageKey]);

  if (!prompt || dismissed) return null;

  return (
    <div className="mb-5 flex items-start gap-3 rounded-lg border border-notice-border bg-notice px-4 py-3 text-sm text-notice-foreground shadow-soft">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-notice-foreground">{ui(prompt.title)}</div>
        <div className="mt-0.5 text-notice-foreground">{ui(prompt.body)}</div>
      </div>
      <Button asChild size="sm" variant="default" className="shrink-0">
        <Link to={prompt.cta.to}>{ui(prompt.cta.label)} <ArrowRight className="ms-1 h-3.5 w-3.5" /></Link>
      </Button>
      <button
        aria-label={ui("Dismiss")}
        onClick={() => { if (storageKey) localStorage.setItem(storageKey, "1"); setDismissed(true); }}
        className="shrink-0 rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-foreground"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/* ─────────────────────────────── Quick actions ───────────────────────────── */

function QuickActions({ defaultRole }: { defaultRole: "client" | "freelancer" }) {
  const ui = useUi();
  const { user } = useAuth();
  const activeRole = (user as any)?.user_metadata?.active_role === "freelancer" || (!(user as any)?.user_metadata?.active_role && defaultRole === "freelancer") ? "freelancer" : "client";
  const actions = activeRole === "freelancer" ? [
    { to: "/jobs", label: ui("Find a Job"), description: ui("Find projects that match your skills."), icon: Compass },
    { to: "/gigs", label: ui("Post a service"), description: ui("Publish or manage your service packages."), icon: BriefcaseBusiness },
    { to: "/proposals", label: ui("My proposals"), description: ui("Track the proposals you have sent."), icon: FileText },
    { to: "/contracts", label: ui("Open contracts"), description: ui("Review your active project work."), icon: FileText },
    { to: "/messages", label: ui("Open messages"), description: ui("Continue a client conversation."), icon: MessageCircle },
  ] as const : [
    { to: "/jobs/new", label: ui("Post a job"), description: ui("Share a project with freelancers."), icon: Plus },
    { to: "/freelancers", label: ui("Find talent"), description: ui("Discover profiles and portfolios."), icon: UserRound },
    { to: "/gigs", label: ui("Browse Services"), description: ui("Find a ready-to-buy service package."), icon: BriefcaseBusiness },
    { to: "/contracts", label: ui("Open contracts"), description: ui("Review your active project work."), icon: FileText },
    { to: "/messages", label: ui("Open messages"), description: ui("Continue a client conversation."), icon: MessageCircle },
  ] as const;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {actions.map(({ to, label, description, icon: Icon }) => (
        <Link
          key={to}
          to={to as any}
          className="group flex min-h-28 items-start gap-3 rounded-2xl border border-border/70 bg-card/90 p-4 shadow-soft transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transform-none"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-foreground group-hover:text-primary">{label}</span>
            <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

/* ──────────────────────────  Sidebar: setup card  ─────────────────────────── */

function SetupAccountCard({ completion }: { completion: ReturnType<typeof profileCompletion> }) {
  const ui = useUi();
  const next = completion.items.find((i) => !i.done);
  return (
    <Card className="rounded-[1.4rem] border-white/80 bg-white/90 p-5 shadow-[0_8px_28px_rgba(40,91,62,0.07)]">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold text-primary">{ui("Complete your profile")}</h3>
        <span className="text-sm font-bold tabular-nums text-primary">{completion.percent}%</span>
      </div>
      <Progress value={completion.percent} className="mt-3 h-2" />
      <p className="mt-3 text-xs text-muted-foreground">
         {ui("A complete profile helps clients understand your experience and services. Finish the steps below.")} </p>
      {next ? (
        <Link
          to="/profile"
          className="mt-4 flex items-center justify-between rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5 text-sm transition hover:border-primary/50 hover:bg-primary/5"
        >
          <span className="min-w-0 truncate font-medium text-foreground">{ui(next.label)}</span>
          <Badge className="shrink-0 bg-primary/15 text-primary hover:bg-primary/20">+{next.contribution}%</Badge>
        </Link>
      ) : (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-primary">
          <CheckCircle2 className="h-4 w-4" />  {ui("All set up")} </div>
      )}
      <Button asChild variant="outline" size="sm" className="mt-3 w-full">
        <Link to="/profile">{ui("View all steps")}</Link>
      </Button>
    </Card>
  );
}

/* ──────────────────────────────  Balance card  ────────────────────────────── */

function BalanceCard({ balance, currency }: { balance: number; currency: string }) {
  const ui = useUi();
  const { t } = useTranslation();
  return (
    <Card className="space-y-4 border border-[#DCEBDD] bg-gradient-to-br from-[#EAF3E8] via-[#F7FAF4] to-white p-5 text-foreground shadow-[0_10px_30px_rgba(40,91,62,0.08)]">
      <div>
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary/75">
          <Wallet className="h-3.5 w-3.5" /> {ui("Balance")}
        </div>
        <div className="mt-2 font-display text-3xl font-bold tabular-nums">
          {balance.toFixed(2)} <span className="text-sm font-medium text-primary/75">{currency}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
          <Link to="/wallet"><Plus className="me-1 h-3.5 w-3.5" />{ui("Add funds")}</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="border-primary/25 bg-white/70 text-primary hover:bg-white hover:text-primary">
          <Link to="/wallet">{t("withdraw.cta")}</Link>
        </Button>
      </div>
    </Card>
  );
}

function TrustScoreCard({ score }: { score: number }) {
  const ui = useUi();
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display font-semibold text-primary">{ui("Trust score")}</h3>
        <span className="font-display text-xl font-bold tabular-nums text-primary">{score}/100</span>
      </div>
      <Progress value={score} className="mt-3 h-2" />
      <p className="mt-3 text-xs text-muted-foreground">{ui("Your Trine trust score and identity status.")}</p>
    </Card>
  );
}

/* ───────────────────────────  Messages panel  ─────────────────────────────── */

function MessagesPanel({ threads, meId }: { threads: any[]; meId?: string }) {
  const ui = useUi();
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<"chats" | "requests">("chats");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const list = threads ?? [];
    if (!q.trim()) return list;
    const needle = q.toLowerCase();
    return list.filter((t) => (t.other?.display_name ?? "").toLowerCase().includes(needle));
  }, [threads, q]);

  return (
    <Card className="overflow-hidden p-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-4 text-left"
      >
        <div className="flex items-center gap-2">
          <h3 className="font-display font-semibold">{ui("Messages")}</h3>
          {threads?.length ? <Badge variant="secondary" className="text-[10px]">{threads.length}</Badge> : null}
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="border-t border-border/60 px-5 pb-5 pt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={ui("Search messages")}
              className="h-9 ps-8"
            />
          </div>

          <div className="mt-3 flex gap-1 rounded-md bg-muted/40 p-1">
            {(["chats", "requests"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setTab(v)}
                className={cn(
                  "flex-1 rounded px-2 py-1 text-xs font-medium capitalize transition",
                  tab === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {ui(v)}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-1">
            {tab === ui("requests") ? (
              <div className="rounded-md border border-dashed border-border/60 p-6 text-center text-xs text-muted-foreground">
                 {ui("No pending requests")} </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-md border border-dashed border-border/60 p-6 text-center text-xs text-muted-foreground">
                 {ui("No conversations yet")} </div>
            ) : (
              filtered.slice(0, 6).map((t) => {
                const name = t.other?.display_name ?? ui("Unknown");
                const initials = name.slice(0, 2).toUpperCase();
                return (
                  <Link
                    key={t.id}
                    to="/messages/$threadId"
                    params={{ threadId: t.id }}
                    className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/60"
                  >
                    <Avatar className="h-9 w-9 shrink-0">
                      {t.other?.avatar_url && <AvatarImage src={t.other.avatar_url} alt="" />}
                      <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium text-foreground">{name}</span>
                        {t.last_message_at && (
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {formatDistanceToNowStrict(new Date(t.last_message_at), { addSuffix: false })}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">{ui("Tap to open conversation")}</div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>

          <Button asChild variant="outline" size="sm" className="mt-3 w-full">
            <Link to="/messages">{ui("Open inbox")}</Link>
          </Button>
        </div>
      )}
    </Card>
  );
}

/* ─────────────────────────  Profile completion util  ─────────────────────── */

function profileCompletion(me: any) {
  const p = me?.profile ?? {};
  const f = me?.freelancer ?? null;
  const isFreelancer = me?.roles?.includes("freelancer");

  const base = [
    { label: "Add your full name", pts: 6, done: !!p.display_name },
    { label: "Add a professional headline", pts: 10, done: !!p.headline },
    { label: "Set your country", pts: 10, done: !!p.country },
    { label: "Verify your identity", pts: 20, done: !!p.id_verified },
  ];
  const freelancerItems = isFreelancer
    ? [
        { label: "Write your bio", pts: 15, done: !!f?.bio },
        { label: "Add skills", pts: 15, done: (f?.skills ?? []).length > 0 },
        { label: "Set hourly rate", pts: 8, done: !!f?.hourly_rate },
        { label: "Add portfolio links", pts: 7, done: (f?.portfolio_urls ?? []).length > 0 },
      ]
    : [];
  const items = [...base, ...freelancerItems];
  const totalPoints = items.reduce((sum, item) => sum + item.pts, 0);
  const completedPoints = items.reduce((sum, item) => sum + (item.done ? item.pts : 0), 0);
  const percent = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0;
  const itemsWithContribution = items.map((item) => ({
    ...item,
    contribution: totalPoints > 0 ? Math.round((item.pts / totalPoints) * 100) : 0,
  }));
  return { percent, items: itemsWithContribution };
}

/* ────────────────────────────  Onboarding  ────────────────────────────── */

function OnboardingCards() {
  const ui = useUi();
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
  const ui = useUi();
  const { t } = useTranslation();
  const fn = useServerFn(addRole);
  const qc = useQueryClient();
  return (
    <Card
      className="cursor-pointer p-6 transition hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-elevated"
      onClick={async () => {
        await fn({ data: { role } });
        qc.invalidateQueries({ queryKey: ["me"] });
      }}
    >
      <h3 className="font-display text-xl font-semibold">{t(`onboarding.${role}`)}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{t(`onboarding.${role}Desc`)}</p>
      <div className="mt-4 text-sm font-medium text-primary">{t("onboarding.continue")} →</div>
    </Card>
  );
}
