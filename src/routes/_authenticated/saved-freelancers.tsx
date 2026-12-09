import { useUi } from "@/i18n/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookmarkFreelancerButton } from "@/components/bookmarks/bookmark-freelancer-button";
import { listSavedFreelancers } from "@/lib/profiles.functions";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/saved-freelancers")({
  head: () => ({ meta: [{ title: "Saved freelancers — Trine" }, { name: "description", content: "Your bookmarked freelancers on Trine." }] }),
  component: SavedFreelancersPage,
});

function SavedFreelancersPage() {
  const ui = useUi();
  const { user } = useAuth();
  const fn = useServerFn(listSavedFreelancers);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["saved-freelancers-list", user?.id],
    enabled: !!user,
    queryFn: () => fn(),
  });
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{ui("Saved freelancers")}</h1>
      <p className="mt-2 text-muted-foreground">{ui("Freelancers you bookmarked for later.")}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading ? [...Array(3)].map((_, i) => <Card key={i} className="h-32 animate-pulse bg-muted/50" />)
          : isError ? <Card className="p-6 text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">{ui("Could not load saved freelancers. Please try again.")}</Card>
          : (data ?? []).map((item: any) => (
            <Card key={item.freelancer_id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <Link to="/freelancers/$id" params={{ id: item.freelancer_id }} className="flex min-w-0 items-center gap-3">
                  {item.profile.avatar_url
                    ? <img src={item.profile.avatar_url} alt={item.profile.display_name} className="h-12 w-12 rounded-full object-cover" />
                    : <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">{item.profile.display_name?.[0] ?? "?"}</div>}
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{item.profile.display_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{item.profile.headline || ui("Freelancer on Trine")}</span>
                  </span>
                </Link>
                <BookmarkFreelancerButton freelancerId={item.freelancer_id} />
              </div>
              {item.freelancer?.bio && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{item.freelancer.bio}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(item.freelancer?.skills ?? []).slice(0, 4).map((skill: string) => <span key={skill} className="rounded-full bg-accent px-2 py-0.5 text-[11px] text-accent-foreground">{skill}</span>)}
              </div>
              <Button asChild variant="outline" size="sm" className="mt-4 w-full">
                <Link to="/freelancers/$id" params={{ id: item.freelancer_id }}>{ui("View profile")}</Link>
              </Button>
            </Card>
          ))}
        {!isLoading && !isError && !data?.length && <Card className="p-10 text-center text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">{ui("No freelancers saved yet. Browse")} <Link to="/freelancers" className="text-primary hover:underline">{ui("find talent")}</Link> {ui("and tap the bookmark icon.")}</Card>}
      </div>
    </div>
  );
}
