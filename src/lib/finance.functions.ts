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
    const [{ data: legacyInvoices, error: legacyError }, { data: contractInvoices, error: contractError }] = await Promise.all([
      context.supabase.from("invoices").select("*").order("issued_at", { ascending: false }).limit(300),
      context.supabase.from("contract_invoices").select("*").order("issued_at", { ascending: false }).limit(300),
    ]);
    if (legacyError) throw new Error(legacyError.message);
    if (contractError) throw new Error(contractError.message);
    return [...(legacyInvoices ?? []), ...(contractInvoices ?? [])]
      .map((r: any) => ({
        ...r,
        role: r.freelancer_id === context.userId ? ("freelancer" as const) : ("client" as const),
      }))
      .sort((a: any, b: any) => String(b.issued_at).localeCompare(String(a.issued_at)))
      .slice(0, 300);
  });

// ============ Freelancer: earnings summary ============

export const getMyEarnings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: legacyInvoices, error: legacyInvoiceError }, { data: contractInvoices, error: contractInvoiceError }, { data: jobs, error: jobsError }, { data: contracts, error: contractsError }] = await Promise.all([
      context.supabase.from("invoices")
        .select("net_amount, gross_amount, commission_amount, currency, issued_at")
        .eq("freelancer_id", context.userId),
      context.supabase.from("contract_invoices")
        .select("net_amount, gross_amount, commission_amount, currency, issued_at")
        .eq("freelancer_id", context.userId),
      context.supabase.from("payment_jobs")
        .select("id, currency, payment_milestones(amount, stage)")
        .eq("freelancer_id", context.userId),
      context.supabase.from("contracts")
        .select("id, currency, milestones(amount, status)")
        .eq("freelancer_id", context.userId)
        .eq("status", "active"),
    ]);
    if (legacyInvoiceError) throw new Error(legacyInvoiceError.message);
    if (contractInvoiceError) throw new Error(contractInvoiceError.message);
    if (jobsError) throw new Error(jobsError.message);
    if (contractsError) throw new Error(contractsError.message);

    const invoices = [...(legacyInvoices ?? []), ...(contractInvoices ?? [])];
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
    let currency = "USD";

    for (const inv of invoices) {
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

    let pendingApproved = 0;
    let inEscrow = 0;
    for (const job of (jobs ?? []) as any[]) {
      for (const milestone of job.payment_milestones ?? []) {
        const net = +Number(milestone.amount).toFixed(2);
        if (milestone.stage === "approved") pendingApproved += net;
        else if (milestone.stage === "funded" || milestone.stage === "delivered") inEscrow += net;
      }
    }
    for (const contract of (contracts ?? []) as any[]) {
      for (const milestone of contract.milestones ?? []) {
        const net = +Number(milestone.amount).toFixed(2);
        if (milestone.status === "submitted") pendingApproved += net;
        else if (milestone.status === "funded") inEscrow += net;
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
      invoiceCount: invoices.length,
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

    let legacyInvoiceQuery = db.from("invoices")
      .select("gross_amount, commission_amount, net_amount, currency, issued_at, invoice_number, job_title, client_name, freelancer_name");
    let contractInvoiceQuery = db.from("contract_invoices")
      .select("gross_amount, commission_amount, net_amount, currency, issued_at, invoice_number, job_title, client_name, freelancer_name");
    let legacyTransactionQuery = db.from("payment_transactions")
      .select("direction, amount, currency, kind, confirmed_at");
    let walletTransactionQuery = db.from("transactions")
      .select("kind, amount, currency, created_at")
      .in("kind", ["deposit", "payout", "commission_client", "commission_freelancer", "commission_refund"]);
    if (from) {
      legacyInvoiceQuery = legacyInvoiceQuery.gte("issued_at", from);
      contractInvoiceQuery = contractInvoiceQuery.gte("issued_at", from);
      legacyTransactionQuery = legacyTransactionQuery.gte("confirmed_at", from);
      walletTransactionQuery = walletTransactionQuery.gte("created_at", from);
    }
    if (to) {
      legacyInvoiceQuery = legacyInvoiceQuery.lt("issued_at", to);
      contractInvoiceQuery = contractInvoiceQuery.lt("issued_at", to);
      legacyTransactionQuery = legacyTransactionQuery.lt("confirmed_at", to);
      walletTransactionQuery = walletTransactionQuery.lt("created_at", to);
    }

    const [
      { data: legacyInvoices, error: legacyInvoiceError },
      { data: contractInvoices, error: contractInvoiceError },
      { data: legacyTransactions, error: legacyTransactionError },
      { data: walletTransactions, error: walletTransactionError },
      { data: legacyPendingMilestones, error: legacyPendingError },
      { data: activeContracts, error: activeContractsError },
    ] = await Promise.all([
      legacyInvoiceQuery.order("issued_at", { ascending: false }).limit(500),
      contractInvoiceQuery.order("issued_at", { ascending: false }).limit(500),
      legacyTransactionQuery.limit(5000),
      walletTransactionQuery.limit(5000),
      db.from("payment_milestones").select("amount, stage, job:payment_jobs(currency)")
        .eq("stage", "approved").eq("dispute_flag", false),
      db.from("contracts").select("id, currency, milestones(amount, status)").eq("status", "active"),
    ]);
    if (legacyInvoiceError) throw new Error(legacyInvoiceError.message);
    if (contractInvoiceError) throw new Error(contractInvoiceError.message);
    if (legacyTransactionError) throw new Error(legacyTransactionError.message);
    if (walletTransactionError) throw new Error(walletTransactionError.message);
    if (legacyPendingError) throw new Error(legacyPendingError.message);
    if (activeContractsError) throw new Error(activeContractsError.message);

    const invoices = [...(legacyInvoices ?? []), ...(contractInvoices ?? [])]
      .sort((a: any, b: any) => String(b.issued_at).localeCompare(String(a.issued_at)));
    const gmv: Record<string, number> = {};
    const commission: Record<string, number> = {};
    for (const inv of invoices) {
      const currency = inv.currency ?? "USD";
      gmv[currency] = +((gmv[currency] ?? 0) + Number(inv.gross_amount)).toFixed(2);
      commission[currency] = +((commission[currency] ?? 0) + Number(inv.commission_amount)).toFixed(2);
    }

    const pendingPayouts: Record<string, number> = {};
    for (const milestone of (legacyPendingMilestones ?? []) as any[]) {
      const currency = milestone.job?.currency ?? "USD";
      pendingPayouts[currency] = +((pendingPayouts[currency] ?? 0) + Number(milestone.amount)).toFixed(2);
    }
    for (const contract of (activeContracts ?? []) as any[]) {
      for (const milestone of contract.milestones ?? []) {
        if (milestone.status !== "submitted") continue;
        const currency = contract.currency ?? "USD";
        pendingPayouts[currency] = +((pendingPayouts[currency] ?? 0) + Number(milestone.amount)).toFixed(2);
      }
    }

    const recon: Record<string, { deposits: number; payouts: number; commission: number; expected: number }> = {};
    const ensureCurrency = (currency: string) => {
      recon[currency] ??= { deposits: 0, payouts: 0, commission: 0, expected: 0 };
      return recon[currency];
    };
    for (const transaction of (legacyTransactions ?? []) as any[]) {
      const currency = transaction.currency ?? "USD";
      const totals = ensureCurrency(currency);
      const amount = Number(transaction.amount);
      if (transaction.direction === "deposit") totals.deposits += amount;
      else if (transaction.direction === "payout") totals.payouts += amount;
      if (transaction.kind === "commission") totals.commission += amount;
    }
    for (const transaction of (walletTransactions ?? []) as any[]) {
      const currency = transaction.currency ?? "USD";
      const totals = ensureCurrency(currency);
      const amount = Number(transaction.amount);
      if (transaction.kind === "deposit") totals.deposits += amount;
      else if (transaction.kind === "payout") totals.payouts += amount;
      else if (transaction.kind === "commission_client" || transaction.kind === "commission_freelancer") {
        totals.commission += amount;
        commission[currency] = +((commission[currency] ?? 0) + amount).toFixed(2);
      } else if (transaction.kind === "commission_refund") {
        totals.commission -= amount;
        commission[currency] = +((commission[currency] ?? 0) - amount).toFixed(2);
      }
    }
    Object.keys(recon).forEach((currency) => {
      recon[currency].deposits = +recon[currency].deposits.toFixed(2);
      recon[currency].payouts = +recon[currency].payouts.toFixed(2);
      recon[currency].commission = +recon[currency].commission.toFixed(2);
      recon[currency].expected = +(recon[currency].deposits - recon[currency].payouts).toFixed(2);
    });

    return {
      range: data.range,
      gmv,
      commission,
      pendingPayouts,
      reconciliation: recon,
      invoices: invoices.slice(0, 50),
      invoiceCount: invoices.length,
    };
  });
