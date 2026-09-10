import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { 
  Bell,
  Wallet as WalletIcon,
  Plus,
  Search,
  ChevronDown,
  ArrowDownToLine, 
  ArrowUpFromLine, 
  Receipt, 
  BarChart3, 
  Share2, 
  Headphones, 
  Gift, 
  Settings, 
  LogOut, 
  Star, 
  ShieldCheck 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import trineLogo from "@/assets/trine-logo.jpg.asset.json";
import { LangToggle } from "./lang-toggle";
import { useAuth } from "@/hooks/use-auth";
import { NotificationBell } from "@/components/notifications/notification-bell";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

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
    await queryClient.cancelQueries();
    queryClient.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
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
                <DropdownMenuContent align="end" className="w-80 bg-[#0F1C13] border border-[#1E3524] rounded-xl p-0 overflow-hidden font-sans">
  {/* Profile Header */}
  <div className="bg-gradient-to-br from-[#122318] to-[#16301E] p-4">
    <div className="flex items-center gap-3">
      <div className="w-11 h-11 rounded-full bg-[#D4A657] flex items-center justify-center text-[#0A120D] font-bold text-sm shrink-0">
        {user?.email?.substring(0, 2).toUpperCase() ?? "JP"}
      </div>
      <div>
        <p className="text-[#E8E6E1] font-semibold text-sm">
          {handle ?? "Justin @justin_paulo"}
        </p>
        <div className="flex items-center gap-1 mt-0.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} size={11} className="text-[#D4A657] fill-[#D4A657]" />
          ))}
          <span className="text-[10px] text-[#8FA396] ml-1">
            {typeof rating === "number" ? rating.toFixed(1) : "0.0"}
          </span>
          <ShieldCheck size={11} className="text-emerald-500 ml-1" />
        </div>
      </div>
    </div>
    <div className="mt-3 pt-3 border-t border-[#1E3524] flex items-center justify-between">
      <span className="text-xs text-[#8FA396] font-medium">Balance</span>
      <span className="text-[#D4A657] font-semibold text-sm">
        {balance} {currency ?? "EGP"}
      </span>
    </div>
  </div>

  {/* Money Actions */}
  <div className="py-1.5">
    {[
      { icon: ArrowDownToLine, label: "Add funds", to: "/wallet" },
      { icon: ArrowUpFromLine, label: "Withdraw funds", to: "/wallet" },
      { icon: Receipt, label: "Transaction history", to: "/wallet" },
      { icon: BarChart3, label: "Financial dashboard", to: "/earnings" },
      { icon: Share2, label: "Referrals", to: "/referrals" },
    ].map(({ icon: Icon, label, to }) => (
      <DropdownMenuItem
        key={label}
        asChild
        className="flex items-center gap-3 px-4 py-2 text-sm text-[#C7D6CC] hover:bg-[#122318] focus:bg-[#122318] focus:text-[#C7D6CC] cursor-pointer transition-colors"
      >
        <Link to={to as any}>
          <Icon size={16} className="text-[#8FA396]" />
          {label}
        </Link>
      </DropdownMenuItem>
    ))}
  </div>

  <DropdownMenuSeparator className="bg-[#1E3524] my-0" />

  {/* Support Section */}
  <div className="py-1.5">
    {[
      { icon: Headphones, label: "Support", to: "/support" },
      { icon: Gift, label: "Invite friends", to: "/referrals" },
    ].map(({ icon: Icon, label, to }) => (
      <DropdownMenuItem
        key={label}
        asChild
        className="flex items-center gap-3 px-4 py-2 text-sm text-[#C7D6CC] hover:bg-[#122318] focus:bg-[#122318] focus:text-[#C7D6CC] cursor-pointer transition-colors"
      >
        <Link to={to as any}>
          <Icon size={16} className="text-[#8FA396]" />
          {label}
        </Link>
      </DropdownMenuItem>
    ))}
  </div>

  <DropdownMenuSeparator className="bg-[#1E3524] my-0" />

  {/* Settings / Logout */}
  <div className="py-1.5">
    <DropdownMenuItem
      asChild
      className="flex items-center gap-3 px-4 py-2 text-sm text-[#C7D6CC] hover:bg-[#122318] focus:bg-[#122318] focus:text-[#C7D6CC] cursor-pointer transition-colors"
    >
      <Link to={"/settings" as any}>
        <Settings size={16} className="text-[#8FA396]" />
        Settings
      </Link>
    </DropdownMenuItem>
    <DropdownMenuItem
      className="flex items-center gap-3 px-4 py-2 text-sm text-[#C7D6CC] hover:bg-[#122318] focus:bg-[#122318] focus:text-[#C7D6CC] cursor-pointer transition-colors"
    >
      <LogOut size={16} className="text-[#8FA396]" />
      Logout
    </DropdownMenuItem>
  </div>

  <div className="px-4 py-2 border-t border-[#1E3524]">
    <p className="text-[9px] text-[#4A5C50]">Trine v1.0 - Pilot build</p>
  </div>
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
                <DropdownMenuContent align="end" className="w-80 bg-[#0F1C13] border border-[#1E3524] rounded-xl p-0 overflow-hidden font-sans">
  {/* Profile Header */}
  <div className="bg-gradient-to-br from-[#122318] to-[#16301E] p-4">
    <div className="flex items-center gap-3">
      <div className="w-11 h-11 rounded-full bg-[#D4A657] flex items-center justify-center text-[#0A120D] font-bold text-sm shrink-0">
        {initials ?? "JP"}
      </div>
      <div>
        <p className="text-[#E8E6E1] font-semibold text-sm">
          {user?.email?.split('@')[0] ?? "Justin"}
        </p>
        <div className="flex items-center gap-1 mt-0.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} size={11} className="text-[#D4A657] fill-[#D4A657]" />
          ))}
          <span className="text-[10px] text-[#8FA396] ml-1">0.0</span>
          <ShieldCheck size={11} className="text-emerald-500 ml-1" />
        </div>
      </div>
    </div>
    <div className="mt-3 pt-3 border-t border-[#1E3524] flex items-center justify-between">
      <span className="text-xs text-[#8FA396] font-medium">Balance</span>
      <span className="text-[#D4A657] font-semibold text-sm">0.00 EGP</span>
    </div>
  </div>

  {/* Money Actions */}
  <div className="py-1.5">
    {[
      { icon: ArrowDownToLine, label: "Add funds", to: "/wallet" },
      { icon: ArrowUpFromLine, label: "Withdraw funds", to: "/wallet" },
      { icon: Receipt, label: "Transaction history", to: "/wallet" },
      { icon: BarChart3, label: "Financial dashboard", to: "/earnings" },
      { icon: Share2, label: "Referrals", to: "/referrals" },
    ].map(({ icon: Icon, label, to }) => (
      <DropdownMenuItem
        key={label}
        asChild
        className="flex items-center gap-3 px-4 py-2 text-sm text-[#C7D6CC] hover:bg-[#122318] focus:bg-[#122318] focus:text-[#C7D6CC] cursor-pointer transition-colors"
      >
        <Link to={to as any}>
          <Icon size={16} className="text-[#8FA396]" />
          {label}
        </Link>
      </DropdownMenuItem>
    ))}
  </div>

  <DropdownMenuSeparator className="bg-[#1E3524] my-0" />

  {/* Support Section */}
  <div className="py-1.5">
    {[
      { icon: Headphones, label: "Support", to: "/support" },
      { icon: Gift, label: "Invite friends", to: "/referrals" },
    ].map(({ icon: Icon, label, to }) => (
      <DropdownMenuItem
        key={label}
        asChild
        className="flex items-center gap-3 px-4 py-2 text-sm text-[#C7D6CC] hover:bg-[#122318] focus:bg-[#122318] focus:text-[#C7D6CC] cursor-pointer transition-colors"
      >
        <Link to={to as any}>
          <Icon size={16} className="text-[#8FA396]" />
          {label}
        </Link>
      </DropdownMenuItem>
    ))}
  </div>

  <DropdownMenuSeparator className="bg-[#1E3524] my-0" />

  {/* Settings / Logout */}
  <div className="py-1.5">
    <DropdownMenuItem
      asChild
      className="flex items-center gap-3 px-4 py-2 text-sm text-[#C7D6CC] hover:bg-[#122318] focus:bg-[#122318] focus:text-[#C7D6CC] cursor-pointer transition-colors"
    >
      <Link to={"/profile" as any}>
        <Settings size={16} className="text-[#8FA396]" />
        Settings
      </Link>
    </DropdownMenuItem>
 <DropdownMenuItem 
  className="flex items-center gap-3 px-4 py-2 cursor-pointer"
  onClick={async () => {
    await signOut();
    window.location.href = "/auth";
  }}
>
  <LogOut size={16} className="text-[#8FA396]" />
  Logout
</DropdownMenuItem>
  </div>

  <div className="px-4 py-2 border-t border-[#1E3524]">
    <p className="text-[9px] text-[#4A5C50]">Trine v1.0 - Pilot build</p>
  </div>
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
