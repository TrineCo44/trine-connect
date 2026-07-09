import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const METHODS = ["vodafone_cash", "instapay", "we_pay", "fawry"] as const;
const STATUSES = ["pending", "processing", "completed", "rejected"] as const;

async function assertAdmin(context: any) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Forbidden");
}

// ============ Payout methods ============

export const listMyPayoutMethods = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("payout_methods")
      .select("*")
      .eq("user_id", context.userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const addPayoutMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({
      method_type: z.enum(METHODS),
      account_identifier: z.string().trim().min(3).max(120),
      is_default: z.boolean().optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    if (data.is_default) {
      await context.supabase.from("payout_methods").update({ is_default: false }).eq("user_id", context.userId);
    }
    const { error } = await context.supabase.from("payout_methods").insert({
      user_id: context.userId,
      method_type: data.method_type,
      account_identifier: data.account_identifier,
      is_default: data.is_default ?? false,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setDefaultPayoutMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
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
      amount: z.number().positive().max(1_000_000),
      currency: z.string().min(3).max(6),
      payout_method_id: z.string().uuid(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: method } = await context.supabase
      .from("payout_methods").select("*")
      .eq("id", data.payout_method_id).eq("user_id", context.userId).maybeSingle();
    if (!method) throw new Error("Payout method not found");

    const { data: wallet } = await context.supabase
      .from("wallets").select("available")
      .eq("user_id", context.userId).eq("currency", data.currency).maybeSingle();
    const available = Number(wallet?.available ?? 0);
    if (available < data.amount) throw new Error("Insufficient balance");

    // Hold funds: subtract from available immediately.
    const { error: wErr } = await context.supabase
      .from("wallets").update({ available: available - data.amount })
      .eq("user_id", context.userId).eq("currency", data.currency);
    if (wErr) throw new Error(wErr.message);

    const { data: inserted, error } = await context.supabase
      .from("withdrawal_requests").insert({
        user_id: context.userId,
        amount: data.amount,
        currency: data.currency,
        method_type: method.method_type,
        account_identifier: method.account_identifier,
      }).select().single();
    if (error) throw new Error(error.message);

    await context.supabase.from("transactions").insert({
      user_id: context.userId,
      kind: "payout",
      amount: data.amount,
      currency: data.currency,
      note: `Withdrawal requested #${inserted.id.slice(0, 8)}`,
    });
    return { ok: true, id: inserted.id };
  });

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
    const { data: current } = await context.supabase
      .from("withdrawal_requests").select("*").eq("id", data.id).single();
    if (!current) throw new Error("Not found");

    // If rejected from a non-completed state, refund held balance back to available.
    if (data.status === "rejected" && current.status !== "rejected" && current.status !== "completed") {
      const { data: wallet } = await context.supabase
        .from("wallets").select("available")
        .eq("user_id", current.user_id).eq("currency", current.currency).maybeSingle();
      await context.supabase.from("wallets").update({
        available: Number(wallet?.available ?? 0) + Number(current.amount),
      }).eq("user_id", current.user_id).eq("currency", current.currency);
      await context.supabase.from("transactions").insert({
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
