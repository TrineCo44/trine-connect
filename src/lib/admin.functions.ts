import { createServerFn } from "@tanstack/react-start";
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
      }
    }
    return {
      activeContracts: contractCount ?? 0,
      openDisputes: openDisputes ?? 0,
      gmv, commission,
      recentTransactions: recentTx ?? [],
    };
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

// TRINE Pay admin monitoring intentionally exposes only operational metadata.
