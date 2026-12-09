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
    if (data.method_type === "card") {
      throw new Error("Card payout details cannot be stored. Card payouts are unavailable until secure gateway tokenization is implemented.");
    }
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
      request_key: z.string().uuid(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    // The database function validates ownership, identity verification,
    // account restrictions and available balance, then atomically debits
    // the wallet and creates the withdrawal + transaction records.
    const { data: result, error } = await context.supabase.rpc("request_withdrawal", {
      _amount: data.amount,
      _payout_method_id: data.payout_method_id,
      _idempotency_key: data.request_key,
    });
    if (error) throw new Error(error.message);

    const withdrawal = Array.isArray(result) ? result[0] : result;
    if (!withdrawal?.withdrawal_id || !withdrawal?.withdrawal_reference) {
      throw new Error("The withdrawal request could not be confirmed");
    }
    return {
      ok: true,
      id: withdrawal.withdrawal_id,
      reference: withdrawal.withdrawal_reference,
    };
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profiles } = ids.length
      ? await supabaseAdmin.from("profiles").select("id, display_name").in("id", ids)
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
    const { error } = await (context.supabase as any).rpc("admin_update_withdrawal", {
      _withdrawal_id: data.id,
      _status: data.status,
      _admin_note: data.admin_note ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
