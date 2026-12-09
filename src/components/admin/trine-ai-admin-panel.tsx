import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useUi } from "@/i18n/ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getTrineAiAdminConfig, updateTrineAiAdminConfig } from "@/lib/ai-admin.functions";

type Config = {
  settings: { enabled: boolean; model: string; global_instructions: string; max_output_tokens: number; mode_costs: Record<string, number> };
  plans: Array<{ plan_key: string; display_name: string; monthly_price_cents: number; monthly_credits: number; enabled: boolean }>;
};

export function TrineAiAdminPanel() {
  const ui = useUi();
  const qc = useQueryClient();
  const getConfig = useServerFn(getTrineAiAdminConfig);
  const saveConfig = useServerFn(updateTrineAiAdminConfig);
  const query = useQuery({ queryKey: ["trine-ai-admin-config"], queryFn: () => getConfig(), retry: false });
  const [draft, setDraft] = useState<Config | null>(null);
  useEffect(() => { if (query.data) setDraft(query.data); }, [query.data]);
  const mutation = useMutation({
    mutationFn: () => {
      if (!draft) throw new Error("Settings are not loaded.");
      return saveConfig({ data: draft });
    },
    onSuccess: (value) => {
      setDraft(value as Config);
      qc.invalidateQueries({ queryKey: ["trine-ai-admin-config"] });
      toast.success(ui("TRINE AI settings saved."));
    },
    onError: (error: any) => toast.error(error?.message ?? ui("Could not save settings.")),
  });

  if (query.isLoading) return <Card className="mt-8 p-5">{ui("Loading TRINE AI controls...")}</Card>;
  if (query.error || !draft) return <Card className="mt-8 p-5 text-destructive">{ui("Could not load TRINE AI controls. Admin access and the database migration are required.")}</Card>;

  const setSetting = (key: string, value: any) => setDraft((old) => old ? ({ ...old, settings: { ...old.settings, [key]: value } }) : old);
  const setCost = (key: string, value: number) => setDraft((old) => old ? ({ ...old, settings: { ...old.settings, mode_costs: { ...old.settings.mode_costs, [key]: value } } }) : old);
  const setPlan = (key: string, field: string, value: any) => setDraft((old) => old ? ({ ...old, plans: old.plans.map((p) => p.plan_key === key ? { ...p, [field]: value } : p) }) : old);

  return <section className="mt-10 space-y-4">
    <div>
      <h2 className="font-display text-xl font-semibold">{ui("TRINE AI control center")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{ui("Manage availability, model, instructions, usage costs, and subscription allowances. API keys remain server-side secrets.")}</p>
    </div>
    <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <div><h3 className="font-semibold">{ui("AI availability")}</h3><p className="text-xs text-muted-foreground">{ui("Turn TRINE AI on or pause it for everyone.")}</p></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.settings.enabled} onChange={(e) => setSetting("enabled", e.target.checked)} />{draft.settings.enabled ? ui("Enabled") : ui("Paused")}</label>
      </div>
      <label className="block space-y-1 text-sm"><span className="font-medium">{ui("OpenAI model ID")}</span><input className="w-full rounded-md border border-input bg-background px-3 py-2" value={draft.settings.model} onChange={(e) => setSetting("model", e.target.value)} placeholder="gpt-6-luna" /><span className="text-xs text-muted-foreground">{ui("Use a model ID available to your OpenAI API project.")}</span></label>
      <label className="block space-y-1 text-sm"><span className="font-medium">{ui("Global AI instructions")}</span><textarea className="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2" maxLength={4000} value={draft.settings.global_instructions} onChange={(e) => setSetting("global_instructions", e.target.value)} placeholder={ui("Add TRINE-specific tone, policies, and guidance...")} /><span className="text-xs text-muted-foreground">{draft.settings.global_instructions.length}/4000</span></label>
      <label className="block space-y-1 text-sm"><span className="font-medium">{ui("Maximum answer tokens")}</span><input type="number" min={100} max={4000} className="w-32 rounded-md border border-input bg-background px-3 py-2" value={draft.settings.max_output_tokens} onChange={(e) => setSetting("max_output_tokens", Number(e.target.value))} /></label>
    </Card>
    <Card className="p-5">
      <h3 className="font-semibold">{ui("AI credit cost by activity")}</h3>
      <p className="mb-3 text-xs text-muted-foreground">{ui("Credits charged for each successful request. Values must be between 1 and 5.")}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(["chat","job","proposal","profile","budget"] as const).map((key) => <label key={key} className="space-y-1 text-sm"><span className="capitalize">{ui(key)}</span><input type="number" min={1} max={5} className="w-full rounded-md border border-input bg-background px-3 py-2" value={draft.settings.mode_costs[key] ?? 1} onChange={(e) => setCost(key, Number(e.target.value))} /></label>)}
      </div>
    </Card>
    <Card className="p-5">
      <h3 className="font-semibold">{ui("Subscription plans")}</h3>
      <p className="mb-4 text-xs text-muted-foreground">{ui("Edit monthly prices and credits. Prices are shown in USD; billing activation is a separate integration.")}</p>
      <div className="space-y-4">
        {draft.plans.map((plan) => <div key={plan.plan_key} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <div><div className="font-medium">{plan.display_name}</div><div className="text-xs text-muted-foreground">{plan.plan_key}</div></div>
          <label className="space-y-1 text-sm"><span>{ui("Monthly price (USD)")}</span><input type="number" min={0} max={1000} step="0.01" className="w-full rounded-md border border-input bg-background px-3 py-2" value={(plan.monthly_price_cents/100).toFixed(2)} onChange={(e) => setPlan(plan.plan_key,"monthly_price_cents",Math.round(Number(e.target.value)*100))} /></label>
          <label className="space-y-1 text-sm"><span>{ui("Monthly credits")}</span><input type="number" min={0} max={1000000} className="w-full rounded-md border border-input bg-background px-3 py-2" value={plan.monthly_credits} onChange={(e) => setPlan(plan.plan_key,"monthly_credits",Number(e.target.value))} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={plan.enabled} onChange={(e) => setPlan(plan.plan_key,"enabled",e.target.checked)} />{ui("Available")}</label>
        </div>)}
      </div>
    </Card>
    <div className="flex justify-end"><Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? ui("Saving...") : ui("Save TRINE AI settings")}</Button></div>
  </section>;
}
