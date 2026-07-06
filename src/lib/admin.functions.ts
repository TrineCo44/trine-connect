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
