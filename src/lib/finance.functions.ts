import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const RANGES = ["this_month", "last_month", "all_time"] as const;
export type FinanceRange = (typeof RANGES)[number];

function rangeBounds(range: FinanceRange) {
  const now = new Date();
  if (range === "all_time") return { from: null as string | null, to: null as string | null };
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  if (range === "this_month") {
    return {
      from: new Date(Date.UTC(y, m, 1)).toISOString(),
      to: new Date(Date.UTC(y, m + 1, 1)).toISOString(),
    };
  }
  return {
    from: new Date(Date.UTC(y, m - 1, 1)).toISOString(),
    to: new Date(Date.UTC(y, m, 1)).toISOString(),
  };
}

// ============ Freelancer: invoices ============

export const listMyInvoices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("invoices")
      .select("*")
      .order("issued_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      ...r,
      role: r.freelancer_id === context.userId ? ("freelancer" as const) : ("client" as const),
    }));
  });

// ============ Freelancer: earnings summary ============

export const getMyEarnings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: invoices }, { data: jobs }] = await Promise.all([
      context.supabase
        .from("invoices")
        .select("net_amount, gross_amount, commission_amount, currency, issued_at")
        .eq("freelancer_id", context.userId),
      context.supabase
        .from("payment_jobs")
        .select("id, currency, payment_milestones(amount, stage)")
        .eq("freelancer_id", context.userId),
    ]);

    const now = new Date();
    const thisKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const lastKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;

    let totalNet = 0;
    let totalGross = 0;
    let totalCommission = 0;
    let thisMonth = 0;
    let lastMonth = 0;
    const byMonth = new Map<string, number>();
    let currency = "EGP";

    for (const inv of invoices ?? []) {
      const net = Number(inv.net_amount);
      totalNet += net;
      totalGross += Number(inv.gross_amount);
      totalCommission += Number(inv.commission_amount);
      currency = inv.currency ?? currency;
      const key = String(inv.issued_at).slice(0, 7);
      byMonth.set(key, +((byMonth.get(key) ?? 0) + net).toFixed(2));
      if (key === thisKey) thisMonth += net;
      if (key === lastKey) lastMonth += net;
    }

    // Pending = approved (or funded/delivered) but not released, net of 10% commission
    let pendingApproved = 0;
    let inEscrow = 0;
    for (const j of (jobs ?? []) as any[]) {
      for (const m of j.payment_milestones ?? []) {
        const net = +(Number(m.amount) * 0.9).toFixed(2);
        if (m.stage === "approved") pendingApproved += net;
        else if (m.stage === "funded" || m.stage === "delivered") inEscrow += net;
      }
    }

    const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);

    return {
      currency,
      totalNet: +totalNet.toFixed(2),
      totalGross: +totalGross.toFixed(2),
      totalCommission: +totalCommission.toFixed(2),
      thisMonth: +thisMonth.toFixed(2),
      lastMonth: +lastMonth.toFixed(2),
      pendingApproved: +pendingApproved.toFixed(2),
      inEscrow: +inEscrow.toFixed(2),
      invoiceCount: (invoices ?? []).length,
      months: months.map(([month, amount]) => ({ month, amount })),
    };
  });

// ============ Admin: financial reporting ============

export const adminFinancials = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ range: z.enum(RANGES).default("all_time") }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { from, to } = rangeBounds(data.range);

    let invQ = db.from("invoices").select("gross_amount, commission_amount, net_amount, currency, issued_at, invoice_number, job_title, client_name, freelancer_name");
    if (from) invQ = invQ.gte("issued_at", from);
    if (to) invQ = invQ.lt("issued_at", to);

    let txQ = db.from("payment_transactions").select("direction, amount, currency, kind, confirmed_at");
    if (from) txQ = txQ.gte("confirmed_at", from);
    if (to) txQ = txQ.lt("confirmed_at", to);

    const [{ data: invoices }, { data: txs }, { data: pendingMs }] = await Promise.all([
      invQ.order("issued_at", { ascending: false }).limit(500),
      txQ.limit(5000),
      db.from("payment_milestones").select("amount, stage, job:payment_jobs(currency)").eq("stage", "approved").eq("dispute_flag", false),
    ]);

    const gmv: Record<string, number> = {};
    const commission: Record<string, number> = {};
    for (const inv of invoices ?? []) {
      const c = inv.currency ?? "EGP";
      gmv[c] = +((gmv[c] ?? 0) + Number(inv.gross_amount)).toFixed(2);
      commission[c] = +((commission[c] ?? 0) + Number(inv.commission_amount)).toFixed(2);
    }

    const pendingPayouts: Record<string, number> = {};
    for (const m of (pendingMs ?? []) as any[]) {
      const c = m.job?.currency ?? "EGP";
      pendingPayouts[c] = +((pendingPayouts[c] ?? 0) + Number(m.amount) * 0.9).toFixed(2);
    }

    const recon: Record<string, { deposits: number; payouts: number; commission: number; expected: number }> = {};
    for (const t of (txs ?? []) as any[]) {
      const c = t.currency ?? "EGP";
      recon[c] ??= { deposits: 0, payouts: 0, commission: 0, expected: 0 };
      const amt = Number(t.amount);
      if (t.direction === "deposit") recon[c].deposits += amt;
      else {
        recon[c].payouts += amt;
        if (t.kind === "commission") recon[c].commission += amt;
      }
    }
    Object.keys(recon).forEach((c) => {
      recon[c].deposits = +recon[c].deposits.toFixed(2);
      recon[c].payouts = +recon[c].payouts.toFixed(2);
      recon[c].commission = +recon[c].commission.toFixed(2);
      recon[c].expected = +(recon[c].deposits - recon[c].payouts).toFixed(2);
    });

    return {
      range: data.range,
      gmv,
      commission,
      pendingPayouts,
      reconciliation: recon,
      invoices: (invoices ?? []).slice(0, 50),
      invoiceCount: (invoices ?? []).length,
    };
  });
