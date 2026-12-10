import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const [{ count: contractCount }, { count: openDisputes }, { data: recentTx }] = await Promise.all([
      context.supabase.from("contracts").select("*", { count: "exact", head: true }).eq("status", "active"),
      context.supabase.from("disputes").select("*", { count: "exact", head: true }).eq("status", "open"),
      context.supabase.from("transactions").select("*").order("created_at", { ascending: false }).limit(30),
    ]);
    // Commission and GMV per currency
    const { data: txAll } = await context.supabase.from("transactions").select("kind, amount, currency");
    const gmv: Record<string, number> = {};
    const commission: Record<string, number> = {};
    for (const t of txAll ?? []) {
      if (t.kind === "escrow_fund") gmv[t.currency] = (gmv[t.currency] ?? 0) + Number(t.amount);
      if (t.kind === "commission_client" || t.kind === "commission_freelancer") {
        commission[t.currency] = (commission[t.currency] ?? 0) + Number(t.amount);
      } else if (t.kind === "commission_refund") {
        commission[t.currency] = (commission[t.currency] ?? 0) - Number(t.amount);
      }
    }
    return {
      activeContracts: contractCount ?? 0,
      openDisputes: openDisputes ?? 0,
      gmv, commission,
      recentTransactions: recentTx ?? [],
    };
  });


export const adminResolveDispute = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    id: z.string().uuid(),
    decision: z.enum(["release", "refund"]),
    refund_client_fee: z.boolean().default(false),
    resolution_note: z.string().trim().min(10).max(2000),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("resolve_milestone_dispute", {
      _admin_id: context.userId,
      _dispute_id: data.id,
      _decision: data.decision,
      _refund_client_fee: data.refund_client_fee,
      _resolution_note: data.resolution_note,
    });
    if (error) throw new Error(error.message);
    return result;
  });


export const adminListDisputes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: disputes, error } = await db.from("disputes")
      .select("id, milestone_id, opened_by, reason, status, created_at")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    if (!disputes?.length) return [];

    const milestoneIds = [...new Set(disputes.map((d: any) => d.milestone_id))];
    const { data: milestones, error: milestoneError } = await db.from("milestones")
      .select("id, contract_id, title, amount, currency")
      .in("id", milestoneIds);
    if (milestoneError) throw new Error(milestoneError.message);

    const contractIds = [...new Set((milestones ?? []).map((m: any) => m.contract_id))];
    const { data: contracts, error: contractError } = await db.from("contracts")
      .select("id, job_id, client_id, freelancer_id")
      .in("id", contractIds);
    if (contractError) throw new Error(contractError.message);

    const jobIds = [...new Set((contracts ?? []).map((c: any) => c.job_id))];
    const userIds = [...new Set((contracts ?? []).flatMap((c: any) => [c.client_id, c.freelancer_id]))];
    const [{ data: jobs, error: jobError }, { data: profiles, error: profileError }] = await Promise.all([
      db.from("jobs").select("id, title").in("id", jobIds),
      db.from("profiles").select("id, display_name").in("id", userIds),
    ]);
    if (jobError) throw new Error(jobError.message);
    if (profileError) throw new Error(profileError.message);

    const milestoneById = new Map((milestones ?? []).map((m: any) => [m.id, m]));
    const contractById = new Map((contracts ?? []).map((c: any) => [c.id, c]));
    const jobById = new Map((jobs ?? []).map((j: any) => [j.id, j]));
    const profileById = new Map((profiles ?? []).map((p: any) => [p.id, p]));

    return disputes.map((dispute: any) => {
      const milestone: any = milestoneById.get(dispute.milestone_id);
      const contract: any = milestone ? contractById.get(milestone.contract_id) : null;
      return {
        ...dispute,
        milestone: milestone ?? null,
        contract: contract ? {
          ...contract,
          job: jobById.get(contract.job_id) ?? null,
          client: profileById.get(contract.client_id) ?? null,
          freelancer: profileById.get(contract.freelancer_id) ?? null,
        } : null,
      };
    });
  });


// Read-only TRINE Pay operations overview. Provider secrets and raw webhook payloads
// are intentionally never returned to the browser.
export const getTrinePayAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !isAdmin) throw new Error("Forbidden — admin only.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const [providers, intents, events, journals] = await Promise.all([
      db.from("trine_payment_providers")
        .select("code, display_name, provider_type, environment, enabled, live_approved, created_at")
        .order("display_name"),
      db.from("trine_payment_intents")
        .select("id, user_id, provider_code, amount, currency, status, client_reference, created_at")
        .order("created_at", { ascending: false }).limit(8),
      db.from("trine_payment_events")
        .select("id, provider_code, provider_event_id, event_type, signature_verified, processing_status, received_at, processed_at")
        .order("received_at", { ascending: false }).limit(8),
      db.from("trine_ledger_journals")
        .select("id, journal_reference, source_type, currency, status, created_at, posted_at")
        .order("created_at", { ascending: false }).limit(8),
    ]);

    const queryError = providers.error || intents.error || events.error || journals.error;
    if (queryError) {
      return {
        available: false,
        message: "TRINE Pay migrations must be applied before this dashboard is available.",
        providers: [], intents: [], events: [], journals: [],
      };
    }

    return {
      available: true,
      message: null,
      providers: providers.data ?? [],
      intents: intents.data ?? [],
      events: events.data ?? [],
      journals: journals.data ?? [],
    };
  });

