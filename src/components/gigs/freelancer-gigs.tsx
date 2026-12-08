import { useUi } from "@/i18n/ui";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { useAuth } from "@/hooks/use-auth";
import { listFreelancerGigs, listMyGigs, saveFreelancerGig, createPackageOrder } from "@/lib/gigs.functions";
import { sendInvitation } from "@/lib/work.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

type Tier = "basic" | "standard" | "premium";
type GigPackage = { price: number; delivery_days: number; revisions: number; description: string };
export type Gig = {
  id: string;
  freelancer_id: string;
  title: string;
  description: string;
  category: string;
  is_active: boolean;
  packages: Record<Tier, GigPackage>;
  freelancer?: { id?: string; display_name?: string; avatar_url?: string | null; headline?: string | null; level?: number; new_seller_active?: boolean } | null;
};

const TIERS: Tier[] = ["basic", "standard", "premium"];
const EMPTY_PACKAGES: Record<Tier, GigPackage> = {
  basic: { price: 5, delivery_days: 7, revisions: 2, description: "" },
  standard: { price: 10, delivery_days: 7, revisions: 2, description: "" },
  premium: { price: 20, delivery_days: 7, revisions: 2, description: "" },
};

export function FreelancerGigs({ freelancerId }: { freelancerId: string }) {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const isOwner = user?.id === freelancerId;
  const publicFn = useServerFn(listFreelancerGigs);
  const mineFn = useServerFn(listMyGigs);
  const { data: publicGigs = [] } = useQuery({
    queryKey: ["freelancer-gigs", freelancerId],
    queryFn: () => publicFn({ data: { freelancer_id: freelancerId } }),
  });
  const { data: myGigs = [] } = useQuery({
    queryKey: ["my-gigs"],
    queryFn: () => mineFn(),
    enabled: isOwner,
  });
  const gigs = (isOwner ? myGigs : publicGigs) as Gig[];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">{t("gigs.title")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("gigs.subtitle")}</p>
        </div>
        {isOwner && <GigEditor onSaved={() => {}} />}
      </div>
      {gigs.length ? (
        gigs.map((gig) => (
          <GigCard key={gig.id} gig={gig} isOwner={isOwner} />
        ))
      ) : (
        <Card className="p-6 text-sm text-muted-foreground">{t("gigs.empty")}</Card>
      )}
    </section>
  );
}

export function GigCatalog({ gigs, query }: { gigs: Gig[]; query: string }) {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const filtered = gigs.filter((gig) => {
    const text = `${gig.title} ${gig.description} ${ui(gig.category)} ${gig.freelancer?.display_name ?? ""}`.toLowerCase();
    return text.includes(query.trim().toLowerCase());
  });
  if (!filtered.length) return <Card className="p-6 text-center text-sm text-muted-foreground">{t("gigs.catalogEmpty")}</Card>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
      {filtered.map((gig) => (
        <Card key={gig.id} className="overflow-hidden">
          <Link to="/freelancers/$id" params={{ id: gig.freelancer_id }} className="block p-5 pb-4">
            <Badge variant="secondary">{ui(gig.category)}</Badge>
            <h3 className="mt-3 font-semibold">{gig.title}</h3>
            <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{gig.description}</p>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {t("gigs.by")} {gig.freelancer?.display_name ?? t("gigs.freelancer")}
              {((gig.freelancer?.level ?? 0) > 0 || gig.freelancer?.new_seller_active) && <Badge variant="secondary" className="text-primary">
                {t(["freelancerLevels.newSeller", "freelancerLevels.level1", "freelancerLevels.level2", "freelancerLevels.topRated", "freelancerLevels.trinePro"][gig.freelancer?.level ?? 0])}
              </Badge>}
            </p>
          </Link>
          <div className="grid gap-px border-t border-border/60 bg-border/60 sm:grid-cols-3">
            {TIERS.map((tier) => (
              <PackageCard key={tier} gig={gig} tier={tier} disabled={user?.id === gig.freelancer_id} />
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

function GigCard({ gig, isOwner }: { gig: Gig; isOwner: boolean }) {
  const ui = useUi();
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{gig.title}</h3>
            <Badge variant={gig.is_active ? "secondary" : "outline"}>
              {t(gig.is_active ? "gigs.active" : "gigs.inactive")}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{ui(gig.category)}</p>
          <p className="mt-3 whitespace-pre-line text-sm text-muted-foreground">{gig.description}</p>
        </div>
        {isOwner && <Button size="sm" variant="outline" onClick={() => setEditing((value) => !value)}>
          {t(editing ? "common.cancel" : "gigs.edit")}
        </Button>}
      </div>
      {editing ? (
        <GigEditor gig={gig} onSaved={() => setEditing(false)} />
      ) : (
        <div className="grid gap-px border-t border-border/60 bg-border/60 sm:grid-cols-3">
          {TIERS.map((tier) => (
            <PackageCard key={tier} gig={gig} tier={tier} disabled={isOwner} />
          ))}
        </div>
      )}
    </Card>
  );
}

function PackageCard({ gig, tier, disabled }: { gig: Gig; tier: Tier; disabled: boolean }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const orderFn = useServerFn(createPackageOrder);
  const pkg = gig.packages[tier];
  const clientFee = Math.round(pkg.price * 0.05 * 100) / 100;
  const total = pkg.price + clientFee;

  const buy = async () => {
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    setBusy(true);
    try {
      const result = await orderFn({ data: { gig_id: gig.id, tier } });
      toast.success(t("gigs.orderCreated"));
      navigate({ to: "/contracts/$id", params: { id: result.contract_id } });
    } catch (error: any) {
      toast.error(error?.message ?? t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold">{t(`gigs.tier.${tier}`)}</h4>
        <span className="font-display text-lg font-bold">USD {pkg.price}</span>
      </div>
      <p className="mt-2 min-h-10 text-xs text-muted-foreground">{pkg.description}</p>
      <p className="mt-2 text-xs">{t("gigs.delivery", { count: pkg.delivery_days })} · {t("gigs.revisions", { count: pkg.revisions ?? 1 })}</p>
      <div className="mt-3 space-y-1 border-t border-border/60 pt-3 text-xs text-muted-foreground">
        <div className="flex justify-between"><span>{t("gigs.clientFee")}</span><span>USD {clientFee.toFixed(2)}</span></div>
        <div className="flex justify-between font-semibold text-foreground"><span>{t("gigs.total")}</span><span>USD {total.toFixed(2)}</span></div>
      </div>
      {!disabled && (
        <Button className="mt-4 w-full" size="sm" disabled={busy || !gig.is_active} onClick={buy}>
          {busy ? t("common.loading") : t("gigs.buyNow")}
        </Button>
      )}
    </div>
  );
}

function GigEditor({ gig, onSaved }: { gig?: Gig; onSaved: () => void }) {
  const ui = useUi();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const saveFn = useServerFn(saveFreelancerGig);
  const [title, setTitle] = useState(gig?.title ?? "");
  const [description, setDescription] = useState(gig?.description ?? "");
  const [category, setCategory] = useState(gig?.category ?? "");
  const [packages, setPackages] = useState<Record<Tier, GigPackage>>(() => gig
    ? Object.fromEntries(TIERS.map((tier) => [tier, { ...EMPTY_PACKAGES[tier], ...gig.packages[tier], revisions: gig.packages[tier]?.revisions ?? 1 }])) as Record<Tier, GigPackage>
    : EMPTY_PACKAGES);
  const [isActive, setIsActive] = useState(gig?.is_active ?? true);
  const [open, setOpen] = useState(!!gig);
  const save = useMutation({
    mutationFn: () => saveFn({ data: {
      id: gig?.id,
      title,
      description,
      category,
      packages,
      is_active: isActive,
    } }),
    onSuccess: () => {
      toast.success(t("gigs.saved"));
      qc.invalidateQueries({ queryKey: ["freelancer-gigs"] });
      qc.invalidateQueries({ queryKey: ["my-gigs"] });
      onSaved();
      setOpen(false);
    },
    onError: (error: any) => toast.error(error?.message ?? t("common.error")),
  });

  return (
    <div className={gig ? "border-t border-border/60 p-5" : ""}>
      {!gig && !open && <Button onClick={() => setOpen(true)}>{t("gigs.create")}</Button>}
      {open && <div className="space-y-4">
        <div>
          <Label>{t("gigs.name")}</Label>
          <Input className="mt-1.5" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("gigs.titlePlaceholder")} />
        </div>
        <div>
          <Label>{t("gigs.description")}</Label>
          <Textarea className="mt-1.5" maxLength={4000} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <Label>{t("gigs.category")}</Label>
          <Input className="mt-1.5" maxLength={100} value={category} onChange={(e) => setCategory(e.target.value)} />
        </div>
        {TIERS.map((tier) => (
          <fieldset key={tier} className="grid gap-3 rounded-md border border-border/60 p-3 sm:grid-cols-[1fr_100px_100px_100px]">
            <legend className="px-1 text-sm font-semibold">{t(`gigs.tier.${tier}`)}</legend>
            <div>
              <Label>{t("gigs.packageDescription")}</Label>
              <Input className="mt-1.5" value={packages[tier].description} onChange={(e) => setPackages({ ...packages, [tier]: { ...packages[tier], description: e.target.value } })} />
            </div>
            <div>
              <Label>{t("gigs.price")}</Label>
              <Input type="number" min={5} max={100000} className="mt-1.5" value={packages[tier].price} onChange={(e) => setPackages({ ...packages, [tier]: { ...packages[tier], price: Number(e.target.value) } })} />
            </div>
            <div>
              <Label>{t("gigs.deliveryDays")}</Label>
              <Input type="number" min={1} max={365} className="mt-1.5" value={packages[tier].delivery_days} onChange={(e) => setPackages({ ...packages, [tier]: { ...packages[tier], delivery_days: Number(e.target.value) } })} />
            </div>
            <div>
              <Label>{t("gigs.revisionsIncluded")}</Label>
              <Input type="number" min={0} max={20} className="mt-1.5" value={packages[tier].revisions} onChange={(e) => setPackages({ ...packages, [tier]: { ...packages[tier], revisions: Number(e.target.value) } })} />
            </div>
          </fieldset>
        ))}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          {t("gigs.publish")}
        </label>
        <div className="flex gap-2">
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? t("common.loading") : t("common.save")}
          </Button>
          <Button variant="outline" onClick={() => { setOpen(false); onSaved(); }}>{t("common.cancel")}</Button>
        </div>
      </div>}
    </div>
  );
}
