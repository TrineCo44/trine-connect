import { useUi } from "@/i18n/ui";
import { appLocale } from "@/i18n/dates";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Copy, Gift, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/referrals")({
  head: () => ({ meta: [{"title": "Referrals — Trine"}, {"name": "description", "content": "Track your invitations and referral rewards on Trine."}, {"property": "og:title", "content": "Referrals — Trine"}, {"property": "og:description", "content": "Track your invitations and referral rewards on Trine."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: ReferralsPage,
});

function makeCode(userId: string) {
  return (userId.replace(/-/g, "").slice(0, 6) + Math.random().toString(36).slice(2, 5)).toUpperCase();
}

function ReferralsPage() {
  const ui = useUi();
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  const { data: code } = useQuery({
    queryKey: ["my-referral-code", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("referral_code").eq("id", user!.id).maybeSingle();
      if (data?.referral_code) return data.referral_code;
      const next = makeCode(user!.id);
      const { error } = await supabase.from("profiles").update({ referral_code: next }).eq("id", user!.id);
      if (error) throw error;
      return next;
    },
  });

  const { data: referrals } = useQuery({
    queryKey: ["my-referrals", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("referrals")
        .select("id, status, reward_amount, reward_currency, created_at, rewarded_at, referred_user_id")
        .eq("referrer_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const link = code && typeof window !== "undefined" ? `${window.location.origin}/auth?ref=${code}` : "";
  const rows = referrals ?? [];
  const rewarded = rows.filter((r) => r.status === "rewarded");
  const earned = rewarded.reduce((s, r) => s + Number(r.reward_amount ?? 0), 0);
  const currency = rewarded[0]?.reward_currency ?? "USD";

  const copy = async () => {
    await navigator.clipboard.writeText(link || (code ?? ""));
    setCopied(true);
    toast.success(ui("Referral link copied"));
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{ui("Referral program")}</h1>
      <p className="mt-2 text-muted-foreground">
         {ui("Invite clients and freelancers to Trine. When they sign up and complete their first released milestone, you earn a reward.")} </p>

      <Card className="mt-6 p-6">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{ui("Your referral code")}</div>
        <div className="mt-1 font-display text-3xl font-bold tabular-nums text-primary">{code ?? "…"}</div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="flex-1 truncate rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            {link || ui("Loading…")}
          </div>
          <Button onClick={copy} disabled={!code} className="shrink-0">
            {copied ? <Check className="me-1 h-4 w-4" /> : <Copy className="me-1 h-4 w-4" />}
             {ui("Copy link")} </Button>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <Users className="h-4 w-4 text-primary" />
          <div className="mt-2 font-display text-2xl font-bold tabular-nums">{rows.length}</div>
          <div className="text-xs text-muted-foreground">{ui("Total invites")}</div>
        </Card>
        <Card className="p-5">
          <Gift className="h-4 w-4 text-primary" />
          <div className="mt-2 font-display text-2xl font-bold tabular-nums">{rewarded.length}</div>
          <div className="text-xs text-muted-foreground">{ui("Rewarded")}</div>
        </Card>
        <Card className="p-5">
          <div className="h-4 text-xs font-semibold text-primary">{currency}</div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums">{earned.toFixed(2)}</div>
          <div className="text-xs text-muted-foreground">{ui("Rewards earned")}</div>
        </Card>
      </div>

      <h2 className="mt-10 font-display text-xl font-semibold">{ui("Your referrals")}</h2>
      <div className="mt-3 space-y-2">
        {rows.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
             {ui("No referrals yet. Share your link to get started.")} </Card>
        ) : (
          rows.map((r) => (
            <Card key={r.id} className="flex items-center justify-between p-4">
              <div>
                <div className="text-sm font-medium">{ui("Invited user")}</div>
                <div className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString(appLocale())}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold tabular-nums">
                  {Number(r.reward_amount ?? 0) > 0 ? `${r.reward_currency} ${Number(r.reward_amount).toFixed(2)}` : "—"}
                </span>
                <Badge variant={r.status === "rewarded" ? "default" : "secondary"}>{ui(r.status)}</Badge>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
