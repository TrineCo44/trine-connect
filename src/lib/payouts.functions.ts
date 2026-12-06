import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { WITHDRAWAL_MIN_USD, WITHDRAWAL_MAX_USD } from "@/lib/finance.constants";

const METHODS = ["vodafone_cash", "instapay", "we_pay", "fawry", "bank_account", "paypal", "payoneer"] as const;
const STATUSES = ["pending", "processing", "completed", "rejected"] as const;
// One withdrawal processing fee for every payout method.
const WITHDRAWAL_FEE_RATE = 0.05;
const FEE_RATE: Record<string, number> = Object.fromEntries(
  METHODS.map((method) => [method, WITHDRAWAL_FEE_RATE]),
);

async function assertAdmin(context: any) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

function validateIdentifier(type: string, raw: string) {
  const v = raw.replace(/\s+/g, "");
  switch (type) {
    case "vodafone_cash": case "we_pay": case "fawry":
      if (!/^01[0-9]{9}$/.test(v)) throw new Error("Enter a valid Egyptian mobile number (01xxxxxxxxx)");
      return v;
    case "instapay":
      if (!/^01[0-9]{9}$/.test(v) && !/^[A-Za-z0-9._-]+@instapay$/i.test(v)) throw new Error("Enter a mobile number or name@instapay");
      return v;
    case "bank_account":
      if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/i.test(v) && !/^[0-9]{8,20}$/.test(v)) throw new Error("Enter a valid IBAN or account number");
      return v.toUpperCase();
    case "paypal":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Error("Enter your PayPal email");
      return v.toLowerCase();
    case "payoneer":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && !/^[0-9]{5,15}$/.test(v)) throw new Error("Enter your Payoneer email or customer ID");
      return v;
  }
  return v;
}

// ============ Payout methods ============

export const listMyPayoutMethods = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any)
      .from("payout_methods")
      .select("*")
      .eq("user_id", context.userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as any[];
  });

export const addPayoutMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      method_type: z.enum(METHODS),
      account_identifier: z.string().trim().min(3).max(120),
      holder_name: z.string().trim().max(120).optional(),
      bank_name: z.string().trim().max(120).optional(),
      nickname: z.string().trim().max(60).optional(),
      country: z.string().trim().max(2).optional(),
      is_default: z.boolean().optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const ident = validateIdentifier(data.method_type, data.account_identifier);
    if (data.method_type === "bank_account" && !data.holder_name) {
      throw new Error("Account holder name is required");
    }
    if (data.method_type === "bank_account" && !data.bank_name) throw new Error("Bank name is required");
    if (data.method_type === "paypal" && (data.country ?? "").toUpperCase() === "EG") {
      throw new Error("PayPal can't receive money in Egypt. Use Payoneer, a bank account or a local wallet.");
    }
    const { count } = await db.from("payout_methods").select("id", { count: "exact", head: true }).eq("user_id", context.userId);
    const makeDefault = data.is_default || !count;
    if (makeDefault) {
      await db.from("payout_methods").update({ is_default: false }).eq("user_id", context.userId);
    }
    const { error } = await db.from("payout_methods").insert({
      user_id: context.userId,
      method_type: data.method_type,
      account_identifier: ident,
      holder_name: data.holder_name || null,
      bank_name: data.bank_name || null,
      nickname: data.nickname || null,
      country: data.country?.toUpperCase() || null,
      is_default: makeDefault,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setDefaultPayoutMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: method, error: lookupError } = await (context.supabase as any)
      .from("payout_methods").select("method_type")
      .eq("id", data.id).eq("user_id", context.userId).maybeSingle();
    if (lookupError) throw new Error(lookupError.message);
    if (!method || method.method_type === "card") throw new Error("This payout method can't be selected for withdrawals");
    await context.supabase.from("payout_methods").update({ is_default: false }).eq("user_id", context.userId);
    const { error } = await context.supabase
      .from("payout_methods").update({ is_default: true })
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePayoutMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("payout_methods").delete()
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ Withdrawal requests ============

export const listMyWithdrawals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("withdrawal_requests").select("*")
      .eq("user_id", context.userId)
      .order("requested_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const requestWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      amount: z.number()
        .min(WITHDRAWAL_MIN_USD, { message: `The minimum withdrawal is USD ${WITHDRAWAL_MIN_USD}.` })
        .max(WITHDRAWAL_MAX_USD, { message: `The maximum withdrawal is USD ${WITHDRAWAL_MAX_USD} per request. Split larger amounts into smaller requests.` }),
      currency: z.literal("USD"),
      payout_method_id: z.string().uuid(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles").select("id_verified").eq("id", context.userId).maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (profile?.id_verified !== true) {
      throw new Error("Identity verification is required before you can withdraw");
    }
    if (data.currency !== "USD") throw new Error("Withdrawals are currently available in USD only");
    if (data.amount < WITHDRAWAL_MIN_USD) throw new Error(`The minimum withdrawal is ${WITHDRAWAL_MIN_USD}.`);
    if (data.amount > WITHDRAWAL_MAX_USD) throw new Error(`The maximum withdrawal is ${WITHDRAWAL_MAX_USD} per request. Split larger amounts into smaller requests.`);

    const { data: method, error: methodError } = await (context.supabase as any)
      .from("payout_methods").select("*")
      .eq("id", data.payout_method_id).eq("user_id", context.userId).maybeSingle();
    if (methodError) throw new Error(methodError.message);
    if (!method) throw new Error("Payout method not found");
    if (method.method_type === "card" || !method.account_identifier) {
      throw new Error("Card withdrawals are unavailable until secure gateway tokenization is connected");
    }
    // Wallet and ledger writes are server-only; the caller is verified above.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;

    const { data: wallet } = await db
      .from("wallets").select("available")
      .eq("user_id", context.userId).eq("currency", data.currency).maybeSingle();
    const available = Number(wallet?.available ?? 0);
    if (available < data.amount) throw new Error("Insufficient balance");

    const fee = Math.round(data.amount * (FEE_RATE[method.method_type] ?? 0) * 100) / 100;
    const reference = `WD-${Date.now().toString(36).toUpperCase()}`;

    const { data: updatedWallet, error: wErr } = await db
      .from("wallets").update({ available: available - data.amount })
      .eq("user_id", context.userId).eq("currency", data.currency).eq("available", available)
      .select("available").maybeSingle();
    if (wErr) throw new Error(wErr.message);
    if (!updatedWallet) throw new Error("Your wallet balance changed. Refresh and try again.");

    const { data: inserted, error } = await db
      .from("withdrawal_requests").insert({
        user_id: context.userId,
        amount: data.amount,
        currency: data.currency,
        method_type: method.method_type,
        account_identifier: method.account_identifier,
        holder_name: method.holder_name,
        bank_name: method.bank_name,
        fee_amount: fee,
        reference,
      }).select().single();
    if (error) {
      await db.from("wallets").update({ available })
        .eq("user_id", context.userId).eq("currency", data.currency)
        .eq("available", available - data.amount);
      throw new Error(error.message);
    }

    await db.from("transactions").insert({
      user_id: context.userId,
      kind: "payout",
      amount: data.amount,
      currency: data.currency,
      payment_method: method.method_type,
      reference,
      note: `Withdrawal requested ${reference}`,
    });
    return { ok: true, id: inserted.id, reference };
  });

export const getWithdrawalFeeRates = createServerFn({ method: "GET" }).handler(async () => FEE_RATE);

// ============ Admin ============

export const adminListWithdrawals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ status: z.enum(STATUSES).optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    let q = context.supabase.from("withdrawal_requests").select("*")
      .order("requested_at", { ascending: false }).limit(200);
    if (data.status) q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const ids = [...new Set((rows ?? []).map((r: any) => r.user_id))];
    const { data: profiles } = ids.length
      ? await context.supabase.from("profiles").select("id, display_name").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    return (rows ?? []).map((r: any) => ({ ...r, user: byId.get(r.user_id) ?? null }));
  });

export const adminUpdateWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      id: z.string().uuid(),
      status: z.enum(STATUSES),
      admin_note: z.string().max(2000).optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: current } = await db
      .from("withdrawal_requests").select("*").eq("id", data.id).single();
    if (!current) throw new Error("Not found");

    // If rejected from a non-completed state, refund held balance back to available.
    if (data.status === "rejected" && current.status !== "rejected" && current.status !== "completed") {
      const { data: wallet } = await db
        .from("wallets").select("available")
        .eq("user_id", current.user_id).eq("currency", current.currency).maybeSingle();
      await db.from("wallets").update({
        available: Number(wallet?.available ?? 0) + Number(current.amount),
      }).eq("user_id", current.user_id).eq("currency", current.currency);
      await db.from("transactions").insert({
        user_id: current.user_id, kind: "deposit",
        amount: Number(current.amount), currency: current.currency,
        note: `Withdrawal #${current.id.slice(0, 8)} rejected — refunded`,
      });
    }

    const { error } = await context.supabase.from("withdrawal_requests").update({
      status: data.status,
      admin_note: data.admin_note ?? current.admin_note,
      processed_at: data.status === "pending" ? null : new Date().toISOString(),
      processed_by: context.userId,
    }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
