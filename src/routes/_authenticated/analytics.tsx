import { useUi } from "@/i18n/ui";
import { appLocale } from "@/i18n/dates";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { getMyFreelancerAnalytics } from "@/lib/profiles.functions";
import { Card } from "@/components/ui/card";
import { BarChart3, Eye, Users, FileText, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({ meta: [{ title: "Freelancer analytics — Trine" }, { name: "description", content: "Track your profile views and freelance performance on Trine." }] }),
  component: FreelancerAnalyticsPage,
});

function FreelancerAnalyticsPage() {
  const ui = useUi();
  const { user } = useAuth();
  const fn = useServerFn(getMyFreelancerAnalytics);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["freelancer-analytics", user?.id],
    enabled: !!user,
    queryFn: () => fn(),
  });
  const metrics = [
    { label: ui("Profile views (all time)"), value: data?.profileViewsAllTime ?? 0, icon: Eye },
    { label: ui("Profile views (30 days)"), value: data?.profileViewsLast30Days ?? 0, icon: BarChart3 },
    { label: ui("Unique visitors (30 days)"), value: data?.uniqueVisitorsLast30Days ?? 0, icon: Users },
    { label: ui("Proposals received"), value: data?.proposalsReceived ?? 0, icon: FileText },
    { label: ui("Accepted proposals"), value: data?.proposalsAccepted ?? 0, icon: CheckCircle2 },
    { label: ui("Completed contracts"), value: data?.completedContracts ?? 0, icon: CheckCircle2 },
  ];
  const maxViews = Math.max(1, ...(data?.dailyViews ?? []).map((day: any) => day.views));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-bold">{ui("Freelancer analytics")}</h1>
        <p className="mt-2 text-muted-foreground">{ui("Understand how clients discover your profile and how your proposals perform.")}</p>
      </div>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((item) => <Card key={item} className="h-28 animate-pulse bg-muted/50" />)}</div>
      ) : isError ? (
        <Card className="p-6 text-sm text-muted-foreground">{ui("Could not load your analytics. Please try again later.")}</Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {metrics.map((metric) => {
              const Icon = metric.icon;
              return <Card key={metric.label} className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted-foreground">{metric.label}</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span>
                </div>
                <div className="mt-3 font-display text-3xl font-bold tabular-nums">{metric.value.toLocaleString(appLocale())}</div>
              </Card>;
            })}
          </div>
          <Card className="p-6">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              <h2 className="font-display text-lg font-semibold">{ui("Profile views over the last 14 days")}</h2>
            </div>
            <div className="mt-6 flex h-48 items-end gap-2">
              {(data?.dailyViews ?? []).map((day: any) => (
                <div key={day.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-[10px] tabular-nums text-muted-foreground">{day.views || ""}</span>
                  <div className="flex w-full flex-1 items-end rounded-t-md bg-muted/50">
                    <div className="w-full rounded-t-md bg-primary transition-all" style={{ height: `${Math.max(day.views ? 8 : 2, (day.views / maxViews) * 100)}%` }} />
                  </div>
                  <span className="text-[9px] text-muted-foreground">{new Date(`${day.date}T00:00:00`).toLocaleDateString(appLocale(), { day: "numeric", month: "short" })}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">{ui("A visitor is counted once per day. Your own profile visits are excluded.")}</p>
          </Card>
        </>
      )}
    </div>
  );
}
