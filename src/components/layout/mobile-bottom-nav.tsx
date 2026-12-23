import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BriefcaseBusiness, Compass, LayoutDashboard, MessageCircle, UserRound } from "lucide-react";
import { useUi } from "@/i18n/ui";
import { getMyProfile } from "@/lib/marketplace.functions";

type Destination = "/dashboard" | "/jobs" | "/freelancers" | "/contracts" | "/tracker" | "/messages" | "/profile";

export function MobileBottomNav({ user }: { user: { id: string; user_metadata?: Record<string, unknown> } | null }) {
  const ui = useUi();
  const getProfile = useServerFn(getMyProfile);
  const { data: me } = useQuery({
    queryKey: ["me"],
    queryFn: () => getProfile(),
    enabled: !!user,
  });

  if (!user) return null;

  const roles = (me?.roles ?? []) as string[];
  const savedRole = typeof window !== "undefined"
    ? window.localStorage.getItem(`trine-active-role-${user.id}`)
    : null;
  const metadataRole = (user as any)?.user_metadata?.active_role;
  // Server-persisted Supabase metadata is authoritative; local storage is only a fallback.
  const role = (metadataRole === "client" || metadataRole === "freelancer")
    ? metadataRole
    : savedRole ?? (roles.includes("freelancer") && !roles.includes("client") ? "freelancer" : "client");
  const isFreelancer = role === "freelancer";

  const items: { to: Destination; label: string; icon: typeof LayoutDashboard }[] = [
    { to: "/dashboard", label: ui("Home"), icon: LayoutDashboard },
    { to: isFreelancer ? "/jobs" : "/freelancers", label: ui("Explore"), icon: Compass },
    { to: isFreelancer ? "/contracts" : "/tracker", label: ui("Work"), icon: BriefcaseBusiness },
    { to: "/messages", label: ui("Messages"), icon: MessageCircle },
    { to: "/profile", label: ui("Profile"), icon: UserRound },
  ];

  return (
    <nav
      aria-label={ui("Main mobile navigation")}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-card/95 shadow-[0_-8px_30px_rgba(20,41,31,0.08)] backdrop-blur-xl pb-[max(env(safe-area-inset-bottom),0.35rem)] md:hidden"
    >
      <div className="mx-auto grid max-w-xl grid-cols-5 px-2 pt-1">
        {items.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to as any}
            activeOptions={{ exact: false }}
            aria-label={label}
            className="group flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-medium text-muted-foreground transition-colors duration-200 hover:bg-accent/70 hover:text-primary data-[status=active]:bg-accent/80 data-[status=active]:text-primary"
          >
            <Icon className="h-5 w-5 transition-transform duration-200 group-hover:-translate-y-0.5 group-data-[status=active]:stroke-[2.5]" aria-hidden="true" />
            <span className="max-w-full truncate">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
