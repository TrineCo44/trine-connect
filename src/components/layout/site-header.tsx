import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Menu, Bell, Wallet as WalletIcon, Star, LogOut, Plus, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import trineLogo from "@/assets/trine-logo.jpg.asset.json";
import { LangToggle } from "./lang-toggle";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyWallet } from "@/lib/contracts.functions";
import { getMyProfile } from "@/lib/marketplace.functions";

export function SiteHeader() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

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
  const trust = (me?.profile as any)?.trust_score ?? 50;
  const rating = Math.max(1, Math.min(5, Math.round((trust / 100) * 5 * 10) / 10));

  const nav = user
    ? [
        { to: "/jobs", label: t("nav.browseJobs") },
        { to: "/dashboard", label: t("dashboard.myJobs") },
        { to: "/messages", label: t("nav.messages") },
      ]
    : [
        { to: "/jobs", label: t("nav.browseJobs") },
        { to: "/freelancers", label: t("nav.findFreelancers") },
        { to: "/how-it-works", label: t("nav.howItWorks") },
      ];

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
              <Button variant="ghost" size="icon" className="relative hidden sm:inline-flex" aria-label="Notifications">
                <Bell className="h-4 w-4" />
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-primary" />
              </Button>
              <Button asChild size="sm" className="hidden shadow-soft sm:inline-flex">
                <Link to="/jobs/new"><Plus className="me-1 h-4 w-4" />{t("dashboard.postAJob")}</Link>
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
                  <DropdownMenuItem asChild><Link to="/tracker">Financial dashboard</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link to="/profile">Settings</Link></DropdownMenuItem>
                  <DropdownMenuItem onClick={() => supabase.auth.signOut()}>
                    <LogOut className="mr-2 h-4 w-4" /> {t("nav.signOut")}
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

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <div className="mt-8 flex flex-col gap-4">
                {nav.map((n) => (
                  <Link key={n.to} to={n.to as any} onClick={() => setOpen(false)} className="text-base font-medium">
                    {n.label}
                  </Link>
                ))}
                {user && (
                  <Button asChild onClick={() => setOpen(false)}>
                    <Link to="/jobs/new"><Plus className="me-1 h-4 w-4" />{t("dashboard.postAJob")}</Link>
                  </Button>
                )}
                {!user && (
                  <>
                    <Link to="/auth" onClick={() => setOpen(false)} className="text-base font-medium">{t("nav.signIn")}</Link>
                    <Button asChild onClick={() => setOpen(false)}>
                      <Link to="/auth">{t("nav.signUp")}</Link>
                    </Button>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
