import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { getMyProfile, myJobs, myProposals, addRole } from "@/lib/marketplace.functions";
import { useQueryClient } from "@tanstack/react-query";
import { listMyContracts, getMyWallet } from "@/lib/contracts.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Briefcase, FileText, Wallet, Handshake } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { t } = useTranslation();
  const profileFn = useServerFn(getMyProfile);
  const jobsFn = useServerFn(myJobs);
  const propsFn = useServerFn(myProposals);
  const contractsFn = useServerFn(listMyContracts);
  const walletFn = useServerFn(getMyWallet);

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => profileFn() });
  const isClient = me?.roles?.includes("client");
  const isFreelancer = me?.roles?.includes("freelancer");
  const isNew = me && me.roles.length === 0;

  const { data: jobs } = useQuery({ queryKey: ["my-jobs"], queryFn: () => jobsFn(), enabled: !!isClient });
  const { data: proposals } = useQuery({ queryKey: ["my-proposals"], queryFn: () => propsFn(), enabled: !!isFreelancer });
  const { data: contracts } = useQuery({ queryKey: ["my-contracts"], queryFn: () => contractsFn() });
  const { data: wallet } = useQuery({ queryKey: ["my-wallet"], queryFn: () => walletFn() });

  if (isNew) {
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">
          {isClient ? t("dashboard.titleClient") : t("dashboard.titleFreelancer")}
        </h1>
        {isClient && (
          <Button asChild className="shadow-soft"><Link to="/jobs/new"><Plus className="me-1 h-4 w-4" /> {t("dashboard.postAJob")}</Link></Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Handshake} label={t("dashboard.activeContracts")} value={(contracts ?? []).filter((c) => c.status === "active").length} />
        {isFreelancer && (
          <Stat icon={FileText} label={t("dashboard.pendingProposals")} value={(proposals ?? []).filter((p) => p.status === "pending").length} />
        )}
        <Stat icon={Wallet} label={t("dashboard.inEscrow")} value={(wallet?.wallets ?? []).reduce((s, w) => s + Number(w.in_escrow), 0).toFixed(2)} />
        <Stat icon={Briefcase} label={isClient ? t("dashboard.myJobs") : t("dashboard.myProposals")} value={(isClient ? jobs?.length : proposals?.length) ?? 0} />
      </div>

      {isClient && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-xl font-semibold">{t("dashboard.myJobs")}</h2>
          {!jobs?.length ? (
            <Card className="p-8 text-center text-muted-foreground">{t("dashboard.noJobs")}</Card>
          ) : (
            <div className="grid gap-3">
              {jobs.map((j) => (
                <Link to="/jobs/$jobId" params={{ jobId: j.id }} key={j.id}>
                  <Card className="flex items-center justify-between p-4 hover:bg-muted/50">
                    <div>
                      <div className="font-semibold">{j.title}</div>
                      <div className="text-xs text-muted-foreground">{j.currency} {j.budget_min}–{j.budget_max} · {j.proposal_count} proposals</div>
                    </div>
                    <Badge variant="secondary">{j.status}</Badge>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {isFreelancer && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-xl font-semibold">{t("dashboard.myProposals")}</h2>
          {!proposals?.length ? (
            <Card className="p-8 text-center text-muted-foreground">{t("dashboard.noProposals")}</Card>
          ) : (
            <div className="grid gap-3">
              {proposals.map((p) => (
                <Card key={p.id} className="flex items-center justify-between p-4">
                  <div>
                    <div className="font-semibold">{p.job?.title ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{p.currency} {p.bid_amount} · {p.delivery_days}d</div>
                  </div>
                  <Badge variant="secondary">{p.status}</Badge>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: any; label: string; value: string | number }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="mt-2 font-display text-2xl font-bold">{value}</div>
    </Card>
  );
}

function RoleCard({ role }: { role: "client" | "freelancer" }) {
  const { t } = useTranslation();
  const fn = useServerFn(addRole);
  const qc = useQueryClient();
  return (
    <Card className="cursor-pointer p-6 transition hover:-translate-y-0.5 hover:shadow-elevated" onClick={async () => {
      await fn({ data: { role } }); qc.invalidateQueries({ queryKey: ["me"] });
    }}>
      <h3 className="font-display text-xl font-semibold">{t(`onboarding.${role}`)}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{t(`onboarding.${role}Desc`)}</p>
      <div className="mt-4 text-sm font-medium text-primary">{t("onboarding.continue")} →</div>
    </Card>
  );
}
