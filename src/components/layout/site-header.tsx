import { useUi } from "@/i18n/ui";
import { supabase } from "@/integrations/supabase/client";
/** @jsx React.createElement */
/** @jsxFrag React.Fragment */
// React is supplied by the application's runtime; keep the JSX factory import
// compatible with environments that do not provide React's type declarations.
// @ts-ignore
import * as React from "react";

type HeaderLinkProps = {
  to: string;
  search?: Record<string, string>;
  activeOptions?: { exact?: boolean };
  children?: any;
  className?: string;
  [key: string]: any;
};

const Link = React.forwardRef<HTMLAnchorElement, HeaderLinkProps>(function Link(
  { to, search, activeOptions: _activeOptions, ...props },
  ref,
) {
  const query = search ? `?${new URLSearchParams(search).toString()}` : "";
  return <a ref={ref} href={`${to}${query}`} {...props} />;
});

function useNavigate() {
  return ({ to, replace }: { to: string; replace?: boolean }) => {
    if (replace) {
      window.history.replaceState({}, "", to);
      window.dispatchEvent(new PopStateEvent("popstate"));
    } else {
      window.location.assign(to);
    }
  };
}
import { useTranslation } from "@/i18n/use-translation";
import { 
  Bell,
  Wallet as WalletIcon,
  Plus,
  Search,
  ArrowDownToLine, 
  ArrowUpFromLine, 
  Receipt, 
  BarChart3, 
  Share2, 
  Headphones, 
  Gift, 
  Settings, 
  LogOut,
  User, 
  Star, 
  ShieldCheck 
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { getMyProfile, addRole } from "@/lib/marketplace.functions";

declare global {
  namespace JSX {
    interface IntrinsicElements {
      [elementName: string]: any;
    }
  }
}

const SECONDARY_TABS: { to: string; label: string }[] = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/tracker", label: "My Jobs" },
  { to: "/gigs", label: "Services" },
  { to: "/contests", label: "Design contests" },
  { to: "/proposals", label: "Proposals" },
  { to: "/contracts", label: "Contracts" },
  { to: "/earnings", label: "Earnings" },
];

export function SiteHeader() {
  const ui = useUi();
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const addRoleFn = useServerFn(addRole);
  const [unreadMessages, setUnreadMessages] = React.useState(0);
  const [activeRole, setActiveRole] = React.useState<"client" | "freelancer">("client");

  const { data: wallet } = useQuery({
    queryKey: ["my-wallet"], queryFn: () => getMyWallet(), enabled: !!user,
  });
  const { data: me } = useQuery({
    queryKey: ["me"], queryFn: () => getMyProfile(), enabled: !!user,
  });

  React.useEffect(() => {
    if (!user) {
      setUnreadMessages(0);
      return;
    }
    let active = true;
    const refreshUnread = async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("kind", "message")
        .is("read_at", null);
      if (active && !error) setUnreadMessages(count ?? 0);
    };
    refreshUnread();
    const channel = supabase
      .channel(`header-unread-messages-${user.id}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}`,
      }, refreshUnread)
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const primary = wallet?.wallets?.[0];
  const balance = Number(primary?.available ?? 0).toFixed(2);
  const currency = primary?.currency ?? "USD";
  const handle = me?.profile?.display_name ?? user?.email?.split("@")[0] ?? "";
  const initials = (handle || "?").slice(0, 2).toUpperCase();
  const trust = (me?.profile as any)?.trust_score ?? 50;
  const rating = Math.max(1, Math.min(5, Math.round((trust / 100) * 5 * 10) / 10));

  const roles: string[] = (me?.roles as string[] | undefined) ?? [];
  const isFreelancer = activeRole === "freelancer";

  React.useEffect(() => {
    if (!user) return;
    const saved = typeof window !== "undefined"
      ? window.localStorage.getItem(`trine-active-role-${user.id}`)
      : null;
    const preferred = saved || (user as any)?.user_metadata?.active_role;
    if ((preferred === "client" || preferred === "freelancer") && roles.includes(preferred)) {
      setActiveRole(preferred);
    } else if (roles.includes("freelancer") && !roles.includes("client")) {
      setActiveRole("freelancer");
    } else {
      setActiveRole("client");
    }
  }, [user?.id, (user as any)?.user_metadata?.active_role, roles.join(",")]);

  const switchRole = async (role: "client" | "freelancer") => {
    try {
      await addRoleFn({ data: { role } });
      const { error } = await supabase.auth.updateUser({ data: { active_role: role } });
      if (error) throw error;
      if (typeof window !== "undefined" && user) {
        window.localStorage.setItem(`trine-active-role-${user.id}`, role);
      }
      setActiveRole(role);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (error: any) {
      console.error("Could not switch Trine account mode", error);
    }
  };

  const primaryCta = isFreelancer
    ? { to: "/profile", label: ui("Post a Service"), icon: Plus }
    : { to: "/jobs/new", label: t("dashboard.postAJob"), icon: Plus };
  const PrimaryCtaIcon = primaryCta.icon;

  const nav = [
    ...(isFreelancer
      ? [{ to: "/jobs", label: t("nav.browseJobs") }, { to: "/gigs", label: ui("Services") }]
      : [{ to: "/freelancers", label: t("nav.findFreelancers") }, { to: "/gigs", label: ui("Browse Services") }]),
    { to: "/messages", label: ui("Messages"), requiresAuth: true },
  ];

  const secondaryTabs = isFreelancer
    ? [
        { to: "/dashboard", label: "Dashboard" },
        { to: "/jobs", label: "Find jobs" },
        { to: "/profile", label: "My Services" },
        { to: "/proposals", label: "Proposals" },
        { to: "/contracts", label: "Contracts" },
        { to: "/earnings", label: "Earnings" },
      ]
    : [
        { to: "/dashboard", label: "Dashboard" },
        { to: "/tracker", label: "My Jobs" },
        { to: "/freelancers", label: "Find Talent" },
        { to: "/contests", label: "Design contests" },
        { to: "/contracts", label: "Contracts" },
        { to: "/earnings", label: "Earnings" },
      ];

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-primary/20 bg-primary text-primary-foreground shadow-soft">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-8">
          <Link to="/" className="flex shrink-0 items-center" aria-label={t("brand.name")}>
            <span className="select-none font-sans text-2xl font-bold tracking-tight leading-none">
              <span className="text-primary-foreground">Trine</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.filter((n) => !n.requiresAuth || !!user).map((n) => (
              <Link key={n.to} to={n.to as any} className="relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-foreground/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70">
                {n.label}
                {n.to === "/messages" && unreadMessages > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-foreground px-1.5 text-[11px] font-bold leading-none text-primary" aria-label={`${unreadMessages} unread messages`}>
                    {unreadMessages > 99 ? "99+" : unreadMessages}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <LangToggle />
          {user ? (
            <React.Fragment>
              <NotificationBell userId={user.id} />

              <Link to="/wallet" className="flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm font-semibold text-foreground transition hover:bg-accent" aria-label={`${ui("Balance")}: ${balance} ${currency}`}>
                <WalletIcon className="h-3.5 w-3.5" />
                <span className="tabular-nums">{balance}</span>
                <span className="text-xs text-muted-foreground">{currency}</span>
              </Link>

              <Button asChild size="sm" className="hidden bg-gold-action text-gold-action-foreground shadow-soft hover:bg-gold-action/90 min-[480px]:inline-flex">
                <Link to={primaryCta.to as any}><PrimaryCtaIcon className="me-1 h-4 w-4" />{primaryCta.label}</Link>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button aria-label={ui("Profile")} className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-foreground text-sm font-bold text-primary shadow-soft transition hover:opacity-90">
                    {initials}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 overflow-hidden rounded-xl border border-border bg-popover p-0 font-sans">
  {/* Profile Header */}
  <div className="bg-gradient-to-br from-sand to-background p-4">
    <div className="flex items-center gap-3">
      <Link to="/profile" aria-label={ui("Open profile")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground transition hover:opacity-90">
        {initials}
      </Link>
      <div>
        <Link to="/profile" className="text-sm font-semibold text-foreground hover:text-primary hover:underline">
          {handle}
        </Link>
        <div className="flex items-center gap-1 mt-0.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} size={11} className="fill-primary text-primary" />
          ))}
          <span className="ml-1 text-[10px] text-muted-foreground">
            {typeof rating === "number" ? rating.toFixed(1) : "0.0"}
          </span>
          <ShieldCheck size={11} className="ml-1 text-success" />
        </div>
      </div>
    </div>
    <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
      <span className="text-xs font-medium text-muted-foreground">{ui("Balance")}</span>
      <span className="text-sm font-semibold text-primary">
        {balance} {currency ?? "USD"}
      </span>
    </div>
  </div>
  

  <div className="border-b border-border px-4 py-3">
    <DropdownMenuLabel className="px-0 text-xs text-muted-foreground">{ui("Account mode")}</DropdownMenuLabel>
    <div className="mt-1 grid grid-cols-2 gap-2">
      <DropdownMenuItem onSelect={() => { void switchRole("client"); }} className={`cursor-pointer justify-center rounded-md ${!isFreelancer ? "bg-primary/10 font-semibold text-primary" : ""}`}>
        {ui("Client")}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => { void switchRole("freelancer"); }} className={`cursor-pointer justify-center rounded-md ${isFreelancer ? "bg-primary/10 font-semibold text-primary" : ""}`}>
        {ui("Freelancer")}
      </DropdownMenuItem>
    </div>
  </div>

  {/* Money Actions */}
  {/* Financial Options */}
        <div className="border-b border-border py-1">
          <DropdownMenuItem className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-accent" asChild>
            <Link to="/wallet">
              <ArrowDownToLine size={16} className="text-muted-foreground" />
               <span>{ui("Financial dashboard")}</span>
            </Link>
          </DropdownMenuItem>

        </div>

{/* Support, Settings & Logout Section */}
        <div className="py-1">
          <DropdownMenuItem className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-accent" asChild>
            <Link to="/help">
              <Headphones size={16} className="text-muted-foreground" />
              <span>{ui("Support")}</span>
            </Link>
          </DropdownMenuItem>

          <DropdownMenuItem className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-accent" asChild>
            <Link to="/settings">
              <Settings size={16} className="text-muted-foreground" />
              <span>{ui("Settings")}</span>
            </Link>
          </DropdownMenuItem>

          <DropdownMenuItem 
            className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-accent"
            onClick={async () => {
              await signOut();
              window.location.href = "/auth";
            }}
          >
            <LogOut size={16} className="text-muted-foreground" />
            <span>{ui("Logout")}</span>
          </DropdownMenuItem>
        </div>

        <div className="border-t border-border px-4 py-2">
          <p className="text-[9px] text-muted-foreground">{ui("Trine v1.0 - Pilot build")}</p>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>

            </React.Fragment>
          ) : (
            <React.Fragment>
              <Button variant="ghost" size="sm" asChild className="hidden text-primary hover:bg-accent hover:text-primary min-[480px]:inline-flex">
                <Link to="/auth">{t("nav.signIn")}</Link>
              </Button>
              <Button size="sm" asChild className="hidden bg-gold-action text-gold-action-foreground shadow-soft hover:bg-gold-action/90 min-[480px]:inline-flex">
                <Link to="/auth" search={{ mode: "signup" as const }}>{t("nav.signUp")}</Link>
              </Button>
            </React.Fragment>
          )}
        </div>
      </div>

      {user && (
        <div className="border-t border-border/70 bg-background/85 text-foreground backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
            {secondaryTabs.map((tab) => (
              <Link
                key={ui(tab.label)}
                to={tab.to as any}
                activeOptions={{ exact: true }}
                className="group relative flex min-h-11 shrink-0 items-center rounded-t-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground data-[status=active]:bg-accent/70 data-[status=active]:text-primary"
              >
                {ui(tab.label)}
                <span className="pointer-events-none absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-primary opacity-0 transition-opacity group-data-[status=active]:opacity-100" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
