import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "@/i18n/use-translation";
import { getMyProfile, addRole } from "@/lib/marketplace.functions";
import { getMyWallet } from "@/lib/contracts.functions";
import { listMyThreads } from "@/lib/messaging.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Plus, Wallet, CheckCircle2, MoreHorizontal, ThumbsUp, ThumbsDown,
  ChevronDown, ChevronUp, Search, X, ShieldCheck, ArrowRight,
} from "lucide-react";
import { formatDistanceToNowStrict } from "@/i18n/dates";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{"title": "Dashboard — Trine"}, {"name": "description", "content": "Your Trine account, announcements, messages and marketplace activity."}, {"property": "og:title", "content": "Dashboard — Trine"}, {"property": "og:description", "content": "Your Trine account, announcements, messages and marketplace activity."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: Dashboard,
});

/* ─────────────────────────  Static Trine feed content  ───────────────────────── */

type Post = {
  id: string;
  author: { name: string; handle: string; initials: string; badge?: string };
  postedAt: string; // ISO
  body: string;
  image?: string;
  likes: number;
  dislikes: number;
};

const TRINE_POSTS: Post[] = [
  {
    id: "p1",
    author: { name: "Trine", handle: "@trine", initials: "TR", badge: "Official" },
    postedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
    body:
      "New: milestone-based escrow is now live for every contract. Fund a milestone, mark it delivered, approve — funds release automatically to the freelancer's wallet. Manual mobile-wallet payouts remain the default while we finish the automated payments integration for Egypt.",
    likes: 128,
    dislikes: 3,
  },
  {
    id: "p2",
    author: { name: "Trine Product", handle: "@product", initials: "TP" },
    postedAt: new Date(Date.now() - 5 * 86400_000).toISOString(),
    body:
      "Tip of the week: verified freelancers get 3× more proposal replies. Head to Settings → Trust & Verification and upload a government ID to unlock a verified badge and a +10 trust score boost.",
    likes: 74,
    dislikes: 2,
  },
  {
    id: "p3",
    author: { name: "Trine Community", handle: "@community", initials: "TC" },
    postedAt: new Date(Date.now() - 8 * 86400_000).toISOString(),
    body:
      "We want your feedback. Which feature should we ship next — team accounts, video calls inside contracts, or invoice PDF exports? Reply on this post or fill the 60-second survey linked in your notifications.",
    likes: 42,
    dislikes: 1,
  },
  {
    id: "p4",
    author: { name: "Trine", handle: "@trine", initials: "TR", badge: "Official" },
    postedAt: new Date(Date.now() - 14 * 86400_000).toISOString(),
    body:
      "Dispute resolution update: our review turnaround is now under 24 hours for milestones under $500. Larger disputes get a dedicated moderator within 48 hours. Stay professional in messages — chat history is the primary evidence we use.",
    likes: 91,
    dislikes: 5,
  },
];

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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="mb-7 rounded-[2rem] border border-primary/15 bg-gradient-to-br from-card via-card to-accent/60 px-6 py-7 shadow-soft sm:px-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-primary sm:text-4xl">
          {me?.profile?.display_name
            ? ui("Welcome back, {{name}}", { name: me.profile.display_name })
            : ui("Welcome back")}
        </h1>
      </div>
      <PromptBanner completion={completion} idVerified={!!me?.profile?.id_verified} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <section className="min-w-0 space-y-5">
          <div className="grid gap-4 min-[480px]:grid-cols-3">
            <Card className="rounded-2xl border-border/70 bg-card/90 p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-elevated">
              <div className="text-xs font-medium text-muted-foreground">{ui("Complete your profile")}</div>
              <div className="mt-1 font-display text-2xl font-bold text-primary tabular-nums">{completion.percent}%</div>
              <Progress value={completion.percent} className="mt-2 h-1.5" />
            </Card>
            <Card className="p-4">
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
            <h2 className="font-display text-xl font-bold text-primary sm:text-2xl">{ui("Recent activity")}</h2>
            <Badge variant="secondary" className="text-[10px]">{TRINE_POSTS.length}</Badge>
          </div>
          {TRINE_POSTS.map((p) => <PostCard key={p.id} post={p} />)}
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
        body: ui("Add a government ID in Trust & Verification to enable withdrawals and get a +10 trust score."),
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

/* ────────────────────────────────  Post card  ────────────────────────────── */

function PostCard({ post }: { post: Post }) {
  const ui = useUi();
  const [expanded, setExpanded] = useState(false);
  const [reaction, setReaction] = useState<"up" | "down" | null>(null);
  const body = ui(post.body);
  const long = body.length > 240;
  const shown = expanded || !long ? body : body.slice(0, 240).trimEnd() + "…";

  return (
    <Card className="rounded-2xl border-border/70 bg-card/90 p-5 shadow-soft transition-all hover:shadow-elevated">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarFallback className="bg-primary/15 text-primary font-semibold">{post.author.initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="truncate font-semibold text-foreground">{ui(post.author.name)}</span>
              {post.author.badge && <Badge variant="secondary" className="text-[10px]">{ui(post.author.badge)}</Badge>}
              <span className="truncate text-xs text-muted-foreground">{post.author.handle}</span>
            </div>
            <div className="text-xs text-muted-foreground">
               {ui("Updated")} {formatDistanceToNowStrict(new Date(post.postedAt), { addSuffix: true })}
            </div>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="rounded p-1.5 text-muted-foreground hover:bg-muted/60" aria-label={ui("Post options")}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem>{ui("Hide this post")}</DropdownMenuItem>
            <DropdownMenuItem>{ui("Report")}</DropdownMenuItem>
            <DropdownMenuItem>{ui("Copy link")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
        {shown}
        {long && (
          <button
            className="ms-1 font-medium text-primary hover:underline"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? ui("less") : ui("…more")}
          </button>
        )}
      </div>

      {post.image && (
        <img src={post.image} alt="" className="mt-3 w-full rounded-md border border-border/60" />
      )}

      <footer className="mt-4 flex items-center gap-1">
        <button
          onClick={() => setReaction((r) => (r === "up" ? null : "up"))}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition",
            reaction === "up" ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted/60",
          )}
        >
          <ThumbsUp className="h-3.5 w-3.5" />
          {post.likes + (reaction === "up" ? 1 : 0)}
        </button>
        <button
          onClick={() => setReaction((r) => (r === "down" ? null : "down"))}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition",
            reaction === "down" ? "bg-destructive/15 text-destructive" : "text-muted-foreground hover:bg-muted/60",
          )}
        >
          <ThumbsDown className="h-3.5 w-3.5" />
          {post.dislikes + (reaction === "down" ? 1 : 0)}
        </button>
      </footer>
    </Card>
  );
}

/* ──────────────────────────  Sidebar: setup card  ─────────────────────────── */

function SetupAccountCard({ completion }: { completion: ReturnType<typeof profileCompletion> }) {
  const ui = useUi();
  const next = completion.items.find((i) => !i.done);
  return (
    <Card className="rounded-2xl border-border/70 bg-card/90 p-5 shadow-soft">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold text-primary">{ui("Complete your profile")}</h3>
        <span className="text-sm font-bold tabular-nums text-primary">{completion.percent}%</span>
      </div>
      <Progress value={completion.percent} className="mt-3 h-2" />
      <p className="mt-3 text-xs text-muted-foreground">
         {ui("A complete profile ranks higher in search, wins more proposals, and unlocks payouts. Finish the steps below.")} </p>
      {next ? (
        <Link
          to="/profile"
          className="mt-4 flex items-center justify-between rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5 text-sm transition hover:border-primary/50 hover:bg-primary/5"
        >
          <span className="min-w-0 truncate font-medium text-foreground">{ui(next.label)}</span>
          <Badge className="shrink-0 bg-primary/15 text-primary hover:bg-primary/20">+{next.pts}%</Badge>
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
    <Card className="space-y-4 border-primary bg-primary p-5 text-primary-foreground shadow-soft">
      <div>
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary-foreground/80">
          <Wallet className="h-3.5 w-3.5" /> {ui("Balance")}
        </div>
        <div className="mt-2 font-display text-3xl font-bold tabular-nums">
          {balance.toFixed(2)} <span className="text-sm font-medium text-primary-foreground/85">{currency}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild size="sm" className="bg-gold-action text-gold-action-foreground hover:bg-gold-action/90">
          <Link to="/wallet"><Plus className="me-1 h-3.5 w-3.5" />{ui("Add funds")}</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="border-primary-foreground/60 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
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
                const unread = false; // placeholder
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
                    {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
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
    : [
        { label: "Post your first job", pts: 20, done: false },
        { label: "Add a payment method", pts: 9, done: false },
      ];
  const items = [...base, ...freelancerItems];
  const percent = Math.min(100, items.reduce((s, i) => s + (i.done ? i.pts : 0), 0));
  return { percent, items };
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
