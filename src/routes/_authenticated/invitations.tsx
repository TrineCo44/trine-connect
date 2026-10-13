import { appLocale } from "@/i18n/dates";
import { useUi } from "@/i18n/ui";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { myInvitations, respondInvitation, withdrawInvitation } from "@/lib/work.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/invitations")({
  head: () => ({
    meta: [
      { title: "Invitations & offers — Trine" },
      { name: "description", content: "Job invitations and direct hire offers on Trine." },
      { property: "og:title", content: "Invitations & offers — Trine" },
      { property: "og:description", content: "Job invitations and direct hire offers on Trine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvitationsPage,
});

function InvitationsPage() {
  const ui = useUi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const listFn = useServerFn(myInvitations);
  const respondFn = useServerFn(respondInvitation);
  const withdrawFn = useServerFn(withdrawInvitation);
  const [tab, setTab] = useState<"received" | "sent">("received");
  const { data } = useQuery({ queryKey: ["invitations"], queryFn: () => listFn() });
  const rows = (data ?? []).filter((r: any) => r.direction === tab);
  const refresh = () => qc.invalidateQueries({ queryKey: ["invitations"] });

  async function respond(id: string, accept: boolean) {
    try {
      const r = await respondFn({ data: { id, accept } });
      refresh();
      if (r.contract_id) { toast.success(ui("Offer accepted — contract started")); navigate({ to: "/contracts/$id", params: { id: r.contract_id } }); }
      else if (r.job_id) { toast.success(ui("Accepted — send your proposal")); navigate({ to: "/jobs/$jobId", params: { jobId: r.job_id } }); }
      else toast.success(ui("Declined"));
    } catch (e: any) { toast.error(e?.message ?? ui("Failed")); }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{ui("Invitations & offers")}</h1>
      <div className="mt-6 flex gap-2">
        <Button size="sm" variant={tab === "received" ? "default" : "outline"} onClick={() => setTab("received")}>{ui("Received")}</Button>
        <Button size="sm" variant={tab === "sent" ? "default" : "outline"} onClick={() => setTab("sent")}>{ui("Sent")}</Button>
      </div>
      <div className="mt-6 space-y-3">
        {rows.map((r: any) => (
          <Card key={r.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant={r.kind === "offer" ? "default" : "secondary"}>{r.kind === "offer" ? ui("Direct offer") : ui("Job invite")}</Badge>
                  <Badge variant="outline">{ui(r.status)}</Badge>
                </div>
                <div className="mt-2 font-semibold">{r.title}</div>
                <div className="text-sm text-muted-foreground">
                  {tab === "received" ? ui("From") : ui("To")} {r.other?.display_name ?? "—"}
                  {r.kind === "offer" && <> · ${r.amount} · {r.delivery_days}  {ui("days")}</>}
                  {" · "}{new Date(r.created_at).toLocaleDateString(appLocale())}
                </div>
                {r.message && <p className="mt-2 whitespace-pre-wrap text-sm">{r.message}</p>}
              </div>
              <div className="flex gap-2">
                {tab === "received" && r.status === "pending" && (<>
                  <Button size="sm" onClick={() => respond(r.id, true)}>{ui("Accept")}</Button>
                  <Button size="sm" variant="outline" onClick={() => respond(r.id, false)}>{ui("Decline")}</Button>
                </>)}
                {tab === "sent" && r.status === "pending" && (
                  <Button size="sm" variant="outline" onClick={async () => { await withdrawFn({ data: { id: r.id } }); refresh(); }}>{ui("Withdraw")}</Button>
                )}
                {r.contract_id && <Button asChild size="sm" variant="secondary"><Link to="/contracts/$id" params={{ id: r.contract_id }}>{ui("Open contract")}</Link></Button>}
              </div>
            </div>
          </Card>
        ))}
        {!rows.length && <Card className="p-8 text-center text-muted-foreground">{ui("Nothing here yet.")}</Card>}
      </div>
    </div>
  );
}
