import { useUi } from "@/i18n/ui";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { BadgeCheck, Star, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getJobFreelancerMatches } from "@/lib/marketplace.functions";

export function JobFreelancerMatches({ jobId }: { jobId: string }) {
  const ui = useUi();
  const fn = useServerFn(getJobFreelancerMatches);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["job-freelancer-matches", jobId],
    queryFn: () => fn({ data: { jobId } }),
  });

  return (
    <Card className="mt-6 p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Users className="h-5 w-5" /></div>
        <div>
          <h2 className="font-display text-lg font-semibold">{ui("Recommended freelancers")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{ui("Matches are ranked using required skills, profile relevance, ratings, experience and verification.")}</p>
        </div>
      </div>
      {isLoading ? (
        <div className="mt-5 space-y-3">{[1, 2, 3].map((item) => <div key={item} className="h-16 animate-pulse rounded-lg bg-muted/60" />)}</div>
      ) : isError ? (
        <p className="mt-4 text-sm text-muted-foreground">{ui("Could not load freelancer matches right now.")}</p>
      ) : data?.length ? (
        <div className="mt-5 space-y-3">
          {data.map((freelancer: any) => (
            <div key={freelancer.freelancer_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 p-3">
              <Link to="/freelancers/$id" params={{ id: freelancer.freelancer_id }} className="flex min-w-0 flex-1 items-center gap-3">
                {freelancer.avatar_url
                  ? <img src={freelancer.avatar_url} alt={freelancer.display_name} className="h-11 w-11 rounded-full object-cover" />
                  : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">{freelancer.display_name?.[0] ?? "?"}</div>}
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                    {freelancer.display_name}
                    {freelancer.id_verified && <BadgeCheck className="h-4 w-4 text-primary" aria-label={ui("ID verified")} />}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{freelancer.headline || ui("Freelancer on Trine")}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {freelancer.matched_skills.slice(0, 3).map((skill: string) => <Badge key={skill} variant="secondary" className="text-[10px]">{skill}</Badge>)}
                  </span>
                </span>
              </Link>
              <div className="flex items-center gap-3">
                <span className="text-end">
                  <span className="block text-sm font-bold text-primary">{freelancer.match_score}%</span>
                  <span className="block text-[10px] text-muted-foreground">{ui("fit score")}</span>
                </span>
                {freelancer.rating_count > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Star className="h-3 w-3 fill-current text-warning" />{freelancer.rating_avg.toFixed(1)}</span>}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">{ui("No strong freelancer matches yet. Add clearer required skills to improve recommendations.")}</p>
      )}
    </Card>
  );
}
