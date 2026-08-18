import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Bell, Wallet as WalletIcon, Star, LogOut, Plus, ChevronDown, Search, Settings, User as UserIcon , Bookmark, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import trineLogo from "@/assets/trine-logo.jpg.asset.json";
import { LangToggle } from "./lang-toggle";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { NotificationBell } from "@/components/notifications/notification-bell";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyWallet } from "@/lib/contracts.functions";
import { getMyProfile } from "@/lib/marketplace.functions";

const SECONDARY_TABS: { to: string; label: string }[] = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/tracker", label: "My Jobs" },
  { to: "/proposals", label: "Proposals" },
  { to: "/contracts", label: "Contracts" },
  { to: "/messages", label: "Messages" },
  { to: "/earnings", label: "Earnings" },
];

export function SiteHeader() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const walletFn = useServerFn(getMyWallet);
  const profileFn = useServerFn(getMyProfile);
  const { data: wallet } = useQuery({
    queryKey: ["my-wallet"], queryFn: () => walletFn(), enabled: !!user,
  });
  const { data: me } = useQuery({
    queryKey: ["me"], queryFn: () => profileFn(), enabled: !!user,
  });

  const primary = wallet?.wallets?.[0];
  const balance = Number(primary?.available ?? 0).toFixed(2);
  const currency = primary?.currency ?? "EGP";
  const handle = me?.profile?.display_name ?? user?.email?.split("@")[0] ?? "";
  const initials = (handle || "?").slice(0, 2).toUpperCase();
  const trust = (me?.profile as any)?.trust_score ?? 50;
  const rating = Math.max(1, Math.min(5, Math.round((trust / 100) * 5 * 10) / 10));

  const roles: string[] = (me?.roles as string[] | undefined) ?? [];
  const isClient = roles.includes("client");
  const isFreelancer = roles.includes("freelancer");
  const primaryCta = isFreelancer && !isClient
    ? { to: "/jobs", label: t("nav.browseJobs"), icon: Search }
    : { to: "/jobs/new", label: t("dashboard.postAJob"), icon: Plus };

  const nav = user
    ? [
        { to: "/jobs", label: t("nav.browseJobs") },
        { to: "/tracker", label: t("dashboard.myJobs") },
        { to: "/messages", label: t("nav.messages") },
      ]
    : [
        { to: "/jobs", label: t("nav.browseJobs") },
        { to: "/freelancers", label: t("nav.findFreelancers") },
        { to: "/how-it-works", label: t("nav.howItWorks") },
      ];

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-8">
          <Link to="/" className="flex shrink-0 items-center" aria-label={t("brand.name")}>
            <img src={trineLogo.url} alt={t("brand.name")} className="h-10 w-auto rounded-full ring-1 ring-primary/30" />
          </Link>
          <nav className="hidden items-center gap-6 md:flex">
            {nav.map((n) => (
              <Link key={n.to} to={n.to as any} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                {n.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <LangToggle />
          {user ? (
            <>
              <NotificationBell userId={user.id} />

              <Button asChild size="sm" className="hidden shadow-soft sm:inline-flex">
                <Link to={primaryCta.to as any}><primaryCta.icon className="me-1 h-4 w-4" />{primaryCta.label}</Link>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1.5 rounded-full border border-border/70 bg-sand/60 px-3 py-1.5 text-sm font-semibold text-foreground shadow-soft transition hover:border-primary/60 hover:bg-sand">
                    <WalletIcon className="h-3.5 w-3.5 text-primary" />
                    <span className="tabular-nums">{balance}</span>
                    <span className="text-xs text-muted-foreground">{currency}</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel className="pb-1">
                    <div className="font-semibold text-foreground">{handle}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <Star className="h-3 w-3 fill-primary text-primary" />
                      <span className="font-medium text-foreground">{rating.toFixed(1)}</span>
                      <span>· Trust {trust}/100</span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <div className="px-2 py-2">
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Balance</div>
                    <div className="mt-1 font-display text-2xl font-bold text-foreground tabular-nums">
                      {balance} <span className="text-sm font-medium text-muted-foreground">{currency}</span>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link to="/wallet">Add funds</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/wallet">Withdraw funds</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/wallet">Transaction history</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/earnings">My earnings &amp; invoices</Link></DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Separate avatar menu for Settings / Sign out */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    aria-label="Account menu"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border/70 bg-sand/60 text-xs font-bold text-foreground shadow-soft transition hover:border-primary/60 hover:bg-sand"
                  >
                    {initials}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link to="/profile" className="flex items-center gap-2">
                      <UserIcon className="h-4 w-4 text-primary" /> Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/profile" className="flex items-center gap-2">
                      <Settings className="h-4 w-4 text-primary" /> {t("nav.settings", { defaultValue: "Settings" })}
                    </Link>
                  </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                <Link to="/saved-jobs" className="flex items-center gap-2">
                  <Bookmark className="h-4 w-4" />
                  Saved Jobs
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/referrals" className="flex items-center gap-2">
                  <Gift className="h-4 w-4" />
                  Referrals
                </Link>
              </DropdownMenuItem>
                                <DropdownMenuItem asChild>
                <Link to="/saved-jobs" className="flex items-center gap-2">
                  <Bookmark className="h-4 w-4" />
                  Saved Jobs
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/referrals" className="flex items-center gap-2">
                  <Gift className="h-4 w-4" />
                  Referrals
                </Link>
              </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="flex items-center gap-2 text-destructive focus:text-destructive">
                    <LogOut className="h-4 w-4" /> {t("nav.signOut")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link to="/auth">{t("nav.signIn")}</Link>
              </Button>
              <Button size="sm" asChild className="hidden shadow-soft sm:inline-flex">
                <Link to="/auth" search={{ mode: "signup" as const }}>{t("nav.signUp")}</Link>
              </Button>
            </>
          )}
        </div>
      </div>

      {user && (
        <div className="border-t border-border/60 bg-background/70">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
            {SECONDARY_TABS.map((tab) => (
              <Link
                key={tab.label}
                to={tab.to as any}
                activeOptions={{ exact: true }}
                className="group relative shrink-0 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[status=active]:text-primary"
              >
                {tab.label}
                <span className="pointer-events-none absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary opacity-0 transition-opacity group-data-[status=active]:opacity-100" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
