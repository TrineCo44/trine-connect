import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

const STAGES = ["pending", "funded", "delivered", "approved", "released"] as const;
const AUTO_APPROVE_DAYS = 7;
// This migrated column is not present in the currently generated database types.
type PaymentMilestoneUpdate = Database["public"]["Tables"]["payment_milestones"]["Update"] & {
  auto_approve_at?: string | null;
};

async function assertAdmin(context: any) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId, _role: "admin",
  });
  if (!data) throw new Error("Forbidden");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

// ============ Read ============

export const listMyJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Run auto-approve for any expired delivered milestones before returning data
    try {
      const db = await admin();
      await db.rpc("auto_approve_payment_milestones");
    } catch {
      // non-blocking – table/function may not be migrated yet on all environments
    }

    const { data: jobs, error } = await context.supabase
      .from("payment_jobs")
      .select("*")
      .or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = (jobs ?? []).map((j: any) => j.id);
    const profileDb = await admin();
    const [{ data: ms }, { data: profiles }] = await Promise.all([
      ids.length
        ? context.supabase.from("payment_milestones").select("*").in("job_id", ids).order("position")
        : Promise.resolve({ data: [] as any[] }),
      Promise.resolve(null).then(async () => {
        const userIds = [...new Set((jobs ?? []).flatMap((j: any) => [j.client_id, j.freelancer_id]).filter(Boolean))];
        if (!userIds.length) return { data: [] as any[] };
        return profileDb.from("profiles").select("id, display_name, trust_score, id_verified").in("id", userIds);
      }),
    ]);
    const byUser = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const byJob = new Map<string, any[]>();
    (ms ?? []).forEach((m: any) => {
      const arr = byJob.get(m.job_id) ?? [];
      arr.push(m); byJob.set(m.job_id, arr);
    });
    return (jobs ?? []).map((j: any) => ({
      ...j,
      client: byUser.get(j.client_id) ?? null,
      freelancer: j.freelancer_id ? byUser.get(j.freelancer_id) ?? null : null,
      milestones: byJob.get(j.id) ?? [],
    }));
  });

export const getMyTrustScore = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("profiles").select("trust_score, id_verified, display_name")
      .eq("id", context.userId).maybeSingle();
    return data ?? { trust_score: 50, id_verified: false, display_name: "" };
  });

// ============ Create ============

export const createJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(4000).optional(),
    freelancer_id: z.string().uuid().nullish(),
    currency: z.string().min(3).max(6).default("USD"),
    milestones: z.array(z.object({
      title: z.string().trim().min(1).max(200),
      amount: z.number().positive().max(10_000_000),
      due_date: z.string().nullish(),
    })).min(1).max(20),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const total = data.milestones.reduce((s, m) => s + m.amount, 0);
    const { data: job, error } = await context.supabase
      .from("payment_jobs").insert({
        client_id: context.userId,
        freelancer_id: data.freelancer_id ?? null,
        title: data.title,
        description: data.description ?? null,
        currency: data.currency,
        total_amount: total,
        status: data.freelancer_id ? "in_progress" : "open",
      }).select().single();
    if (error) throw new Error(error.message);
    const rows = data.milestones.map((m, idx) => ({
      job_id: job.id, title: m.title, amount: m.amount,
      due_date: m.due_date || null, position: idx,
    }));
    const { error: mErr } = await context.supabase.from("payment_milestones").insert(rows);
    if (mErr) throw new Error(mErr.message);
    return { ok: true, id: job.id };
  });

// ============ Party stage transitions ============

export const markDelivered = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: m } = await context.supabase.from("payment_milestones")
      .select("*, job:payment_jobs!inner(freelancer_id)").eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    if (m.job.freelancer_id !== context.userId) throw new Error("Only the freelancer can mark delivered");
    if (m.dispute_flag) throw new Error("Milestone is under dispute");
    if (m.stage !== "funded") throw new Error("Milestone must be funded first");

    const autoApproveAt = new Date();
    autoApproveAt.setDate(autoApproveAt.getDate() + AUTO_APPROVE_DAYS);

    const update: PaymentMilestoneUpdate = {
      stage: "delivered",
      delivered_at: new Date().toISOString(),
      auto_approve_at: autoApproveAt.toISOString(),
    };
    const db = await admin();
    const { error } = await db.from("payment_milestones")
      .update(update as Database["public"]["Tables"]["payment_milestones"]["Update"])
      .eq("id", data.milestone_id);
    if (error) throw new Error(error.message);
    return { ok: true, auto_approve_at: autoApproveAt.toISOString() };
  });

export const approveMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: m } = await context.supabase.from("payment_milestones")
      .select("*, job:payment_jobs!inner(client_id)").eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    if (m.job.client_id !== context.userId) throw new Error("Only the client can approve");
    if (m.dispute_flag) throw new Error("Milestone is under dispute");
    if (m.stage !== "delivered") throw new Error("Milestone must be delivered first");
    const update: PaymentMilestoneUpdate = {
      stage: "approved",
      approved_at: new Date().toISOString(),
      auto_approve_at: null, // clear timer once manually approved
    };
    const db = await admin();
    const { error } = await db.from("payment_milestones")
      .update(update as Database["public"]["Tables"]["payment_milestones"]["Update"])
      .eq("id", data.milestone_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const flagDispute = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    milestone_id: z.string().uuid(),
    category: z.enum(["not_delivered", "quality_mismatch", "payment_not_received", "other"]),
    reason: z.string().trim().min(10).max(2000),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: m } = await context.supabase.from("payment_milestones")
      .select("*, job:payment_jobs!inner(client_id, freelancer_id)")
      .eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    const me = context.userId;
    if (me !== m.job.client_id && me !== m.job.freelancer_id) throw new Error("Forbidden");
    if (m.dispute_flag) throw new Error("This milestone is already under dispute");
    if (m.stage === "released") throw new Error("Milestone already released");
    const db = await admin();
    await db.from("payment_milestones").update({
      dispute_flag: true,
      dispute_reason: data.reason,
      dispute_category: data.category,
      dispute_raised_by: me,
      dispute_raised_at: new Date().toISOString(),
      dispute_resolution_note: null,
      dispute_resolved_in_favor: null,
      dispute_resolved_at: null,
      auto_approve_at: null, // cancel timer on dispute
    }).eq("id", data.milestone_id);
    await db.from("payment_jobs").update({ status: "disputed" }).eq("id", m.job_id);
    return { ok: true };
  });


// ============ Admin actions ============

export const adminConfirmFunded = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    milestone_id: z.string().uuid(),
    wallet_reference: z.string().trim().min(1).max(200),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: m } = await db.from("payment_milestones").select("*, job:payment_jobs(currency)")
      .eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    if (m.stage !== "pending") throw new Error(`Cannot fund from stage ${m.stage}`);
    if (m.dispute_flag) throw new Error("Cleared dispute first");
    await db.from("payment_milestones").update({
      stage: "funded", funded_at: new Date().toISOString(),
    }).eq("id", data.milestone_id);
    await db.from("payment_transactions").insert({
      milestone_id: data.milestone_id, direction: "deposit",
      amount: m.amount, currency: m.job.currency, kind: "principal",
      wallet_reference: data.wallet_reference, confirmed_by: context.userId,
    });
    await db.from("payment_jobs").update({ status: "in_progress" }).eq("id", m.job_id);
    return { ok: true };
  });

export const adminConfirmReleased = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    milestone_id: z.string().uuid(),
    wallet_reference: z.string().trim().min(1).max(200),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: m } = await db.from("payment_milestones")
      .select("*, job:payment_jobs(id, currency, freelancer_id, client_id)")
      .eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    if (m.stage !== "approved") throw new Error(`Cannot release from stage ${m.stage}`);
    if (m.dispute_flag) throw new Error("Dispute must be resolved first");
    const amount = Number(m.amount);
    const freelancer_payout = +(amount * 0.9).toFixed(2);
    const platform_commission = +(amount * 0.1).toFixed(2);
    await db.from("payment_milestones").update({
      stage: "released", released_at: new Date().toISOString(),
    }).eq("id", data.milestone_id);
    await db.from("payment_transactions").insert([
      { milestone_id: data.milestone_id, direction: "payout", amount: freelancer_payout,
        currency: m.job.currency, kind: "principal",
        wallet_reference: data.wallet_reference, confirmed_by: context.userId },
      { milestone_id: data.milestone_id, direction: "payout", amount: platform_commission,
        currency: m.job.currency, kind: "commission",
        wallet_reference: `${data.wallet_reference} (platform 10%)`, confirmed_by: context.userId },
    ]);
    // +5 to freelancer on clean release
    if (m.job.freelancer_id) {
      await db.rpc("adjust_trust_score", { _user_id: m.job.freelancer_id, _delta: 5 });
    }
    // If all milestones released, mark job completed
    const { data: remaining } = await db.from("payment_milestones")
      .select("id, stage").eq("job_id", m.job.id);
    if ((remaining ?? []).every((x: any) => x.stage === "released")) {
      await db.from("payment_jobs").update({ status: "completed" }).eq("id", m.job.id);
    }
    return { ok: true };
  });

export const adminResolveDispute = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    milestone_id: z.string().uuid(),
    in_favor_of: z.enum(["client", "freelancer", "neither"]),
    note: z.string().trim().max(2000).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: m } = await db.from("payment_milestones")
      .select("*, job:payment_jobs(id, client_id, freelancer_id)")
      .eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    await db.from("payment_milestones").update({
      dispute_flag: false,
      dispute_resolution_note: data.note || null,
      dispute_resolved_in_favor: data.in_favor_of,
      dispute_resolved_at: new Date().toISOString(),
    }).eq("id", data.milestone_id);
    // -25 trust score to the losing party (existing trust rules)
    const loser = data.in_favor_of === "client" ? m.job.freelancer_id
      : data.in_favor_of === "freelancer" ? m.job.client_id
      : null;
    if (loser) await db.rpc("adjust_trust_score", { _user_id: loser, _delta: -25 });
    // Return job to prior status heuristically
    await db.from("payment_jobs").update({ status: "in_progress" }).eq("id", m.job.id);
    return { ok: true };
  });


export const adminSetIdVerified = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    user_id: z.string().uuid(), verified: z.boolean(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: p } = await db.from("profiles").select("id_verified").eq("id", data.user_id).single();
    await db.from("profiles").update({ id_verified: data.verified }).eq("id", data.user_id);
    if (data.verified && !p?.id_verified) {
      await db.rpc("adjust_trust_score", { _user_id: data.user_id, _delta: 10 });
    }
    return { ok: true };
  });

export const adminListStage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ stage: z.enum(STAGES) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: ms } = await db.from("payment_milestones")
      .select("*, job:payment_jobs(id, title, currency, client_id, freelancer_id)")
      .eq("stage", data.stage).order("updated_at", { ascending: false }).limit(200);
    const userIds = [...new Set((ms ?? []).flatMap((m: any) =>
      [m.job?.client_id, m.job?.freelancer_id]).filter(Boolean))];
    const { data: profiles } = userIds.length
      ? await db.from("profiles").select("id, display_name, wallet_number").in("id", userIds)
      : { data: [] as any[] };
    const byId = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    return (ms ?? []).map((m: any) => ({
      ...m,
      client: byId.get(m.job?.client_id) ?? null,
      freelancer: m.job?.freelancer_id ? byId.get(m.job.freelancer_id) ?? null : null,
    }));
  });

export const adminListDisputes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: ms } = await db.from("payment_milestones")
      .select("*, job:payment_jobs(id, title, currency, client_id, freelancer_id)")
      .eq("dispute_flag", true).order("dispute_raised_at", { ascending: false }).limit(200);
    const userIds = [...new Set((ms ?? []).flatMap((m: any) =>
      [m.job?.client_id, m.job?.freelancer_id, m.dispute_raised_by]).filter(Boolean))];
    const { data: profiles } = userIds.length
      ? await db.from("profiles").select("id, display_name, trust_score, wallet_number").in("id", userIds)
      : { data: [] as any[] };
    const byId = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    return (ms ?? []).map((m: any) => ({
      ...m,
      client: byId.get(m.job?.client_id) ?? null,
      freelancer: m.job?.freelancer_id ? byId.get(m.job.freelancer_id) ?? null : null,
      raised_by: m.dispute_raised_by ? byId.get(m.dispute_raised_by) ?? null : null,
    }));
  });


export const adminReconciliation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data } = await db.from("payment_transactions")
      .select("direction, amount, currency, kind");
    const totals: Record<string, { deposits: number; payouts: number; commission: number; net: number }> = {};
    (data ?? []).forEach((r: any) => {
      const cur = r.currency;
      totals[cur] ??= { deposits: 0, payouts: 0, commission: 0, net: 0 };
      const amt = Number(r.amount);
      if (r.direction === "deposit") totals[cur].deposits += amt;
      else {
        totals[cur].payouts += amt;
        if (r.kind === "commission") totals[cur].commission += amt;
      }
    });
    Object.keys(totals).forEach((k) => { totals[k].net = +(totals[k].deposits - totals[k].payouts).toFixed(2); });
    return totals;
  });
