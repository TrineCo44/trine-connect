import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const PLATFORM_FEE_CLIENT = 0.05;   // 5%
const PLATFORM_FEE_FREELANCER = 0; // Freelancer commission is 0%; clients pay the 5% platform fee.

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

async function bumpWallet(
  supabase: any,
  user_id: string,
  currency: string,
  delta: { available?: number; in_escrow?: number },
) {
  const { data: existing } = await supabase
    .from("wallets").select("available, in_escrow").eq("user_id", user_id).eq("currency", currency).maybeSingle();
  if (!existing) {
    await supabase.from("wallets").insert({
      user_id, currency,
      available: delta.available ?? 0,
      in_escrow: delta.in_escrow ?? 0,
    });
  } else {
    await supabase.from("wallets").update({
      available: Number(existing.available) + (delta.available ?? 0),
      in_escrow: Number(existing.in_escrow) + (delta.in_escrow ?? 0),
    }).eq("user_id", user_id).eq("currency", currency);
  }
}

export const listMyContracts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("contracts")
      .select("id, job_id, client_id, freelancer_id, total_amount, currency, status, created_at")
      .or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = [...new Set((data ?? []).flatMap((c) => [c.client_id, c.freelancer_id]))];
    const db = await admin();
    const { data: profiles } = ids.length
      ? await db.from("profiles").select("id, display_name, avatar_url").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map<string, any>((profiles ?? []).map((p: any) => [p.id, p]));
    return (data ?? []).map((c) => ({
      ...c,
      client: byId.get(c.client_id) ?? null,
      freelancer: byId.get(c.freelancer_id) ?? null,
    }));
  });

export const getContract = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: c, error } = await context.supabase.from("contracts").select("*").eq("id", data.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!c) return null;
    const db = await admin();
    const [{ data: milestones, error: milestonesError }, { data: profiles, error: profilesError }] = await Promise.all([
      context.supabase.from("milestones").select("*").eq("contract_id", c.id).order("position", { ascending: true }),
      db.from("profiles").select("id, display_name, avatar_url").in("id", [c.client_id, c.freelancer_id]),
    ]);
    if (milestonesError) throw new Error(milestonesError.message);
    if (profilesError) throw new Error(profilesError.message);
    const { data: cancellationRequest, error: cancellationError } = await context.supabase
      .from("contract_cancellation_requests").select("*").eq("contract_id", c.id).maybeSingle();
    if (cancellationError) throw new Error(cancellationError.message);
    const byId = new Map<string, any>((profiles ?? []).map((p: any) => [p.id, p]));
    return {
      ...c,
      milestones: milestones ?? [],
      client: byId.get(c.client_id) ?? null,
      freelancer: byId.get(c.freelancer_id) ?? null,
      cancellationRequest: cancellationRequest ?? null,
    };
  });

export const requestMutualCancellation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    contract_id: z.string().uuid(),
    reason: z.string().trim().min(10).max(2000),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: contract, error: contractError } = await context.supabase.from("contracts")
      .select("id, client_id, freelancer_id, status")
      .eq("id", data.contract_id).maybeSingle();
    if (contractError) throw new Error(contractError.message);
    if (!contract || ![contract.client_id, contract.freelancer_id].includes(context.userId)) {
      throw new Error("Contract not found or access denied");
    }
    if (contract.status !== "active") throw new Error("Only active contracts can be cancelled");

    const db = await import("@/integrations/supabase/client.server").then((m) => m.supabaseAdmin as any);
    const { data: existing, error: existingError } = await db.from("contract_cancellation_requests")
      .select("id, status").eq("contract_id", contract.id).maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing?.status === "pending" || existing?.status === "confirmed") {
      throw new Error("A cancellation request already exists for this contract");
    }

    const { error } = await db.from("contract_cancellation_requests").upsert({
      contract_id: contract.id,
      requested_by: context.userId,
      reason: data.reason,
      status: "pending",
      responded_by: null,
      responded_at: null,
    }, { onConflict: "contract_id" });
    if (error) throw new Error(error.message);
    const recipient = context.userId === contract.client_id ? contract.freelancer_id : contract.client_id;
    const { error: notifyError } = await db.rpc("notify_user", {
      _user_id: recipient,
      _kind: "system",
      _title: "Mutual contract cancellation requested",
      _body: data.reason,
      _link: `/contracts/${contract.id}`,
    });
    if (notifyError) throw new Error(notifyError.message);
    return { ok: true };
  });

export const respondMutualCancellation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    cancellation_id: z.string().uuid(),
    accept: z.boolean(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: request, error } = await db.from("contract_cancellation_requests")
      .select("id, contract_id, requested_by, status, contracts(client_id, freelancer_id)")
      .eq("id", data.cancellation_id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!request || request.status !== "pending") throw new Error("Cancellation request is no longer pending");
    const contract = request.contracts as { client_id: string; freelancer_id: string };
    if (![contract.client_id, contract.freelancer_id].includes(context.userId)
      || request.requested_by === context.userId) {
      throw new Error("Only the other contract party can respond");
    }

    if (!data.accept) {
      const { error: updateError } = await db.from("contract_cancellation_requests")
        .update({ status: "rejected", responded_by: context.userId, responded_at: new Date().toISOString() })
        .eq("id", request.id).eq("status", "pending");
      if (updateError) throw new Error(updateError.message);
      return { ok: true, cancelled: false };
    }

    const { data: refunded, error: cancelError } = await db.rpc("complete_mutual_contract_cancellation", {
      _cancellation_id: request.id,
      _actor_id: context.userId,
    });
    if (cancelError) throw new Error(cancelError.message);
    return { ok: true, cancelled: true, refunded };
  });

export const addMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    contract_id: z.string().uuid(),
    title: z.string().min(1).max(200),
    description: z.string().max(2000).optional(),
    amount: z.number().min(1),
    due_date: z.string().optional().nullable(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: contract } = await context.supabase.from("contracts").select("client_id, currency").eq("id", data.contract_id).single();
    if (!contract || contract.client_id !== context.userId) throw new Error("Not authorized");
    const { data: existing } = await context.supabase.from("milestones").select("position").eq("contract_id", data.contract_id).order("position", { ascending: false }).limit(1);
    const nextPos = (existing?.[0]?.position ?? 0) + 1;
    const { error } = await context.supabase.from("milestones").insert({
      contract_id: data.contract_id,
      title: data.title,
      description: data.description || null,
      amount: data.amount,
      currency: contract.currency,
      due_date: data.due_date || null,
      position: nextPos,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const fundMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: m } = await context.supabase.from("milestones").select("*, contracts(client_id, freelancer_id)").eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    const contract = (m as any).contracts as { client_id: string; freelancer_id: string };
    if (contract.client_id !== context.userId) throw new Error("Only the client can fund");
    if (m.status !== "pending") throw new Error("Milestone already funded");
    const amount = Number(m.amount);
    const clientFee = +(amount * PLATFORM_FEE_CLIENT).toFixed(2);
    const totalCharge = amount + clientFee;

    // TODO(Stripe): replace with real PaymentIntent. For now, book to wallet.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    await context.supabase.from("milestones").update({ status: "funded" }).eq("id", m.id);
    await bumpWallet(db, contract.client_id, m.currency, { in_escrow: amount });
    await db.from("transactions").insert([
      { user_id: contract.client_id, contract_id: m.contract_id, milestone_id: m.id, kind: "escrow_fund", amount, currency: m.currency, note: "Escrow funding" },
      { user_id: contract.client_id, contract_id: m.contract_id, milestone_id: m.id, kind: "commission_client", amount: clientFee, currency: m.currency, note: "5% client fee" },
    ]);
    return { ok: true, charged: totalCharge };
  });

export const submitMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid(), note: z.string().max(2000).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: m } = await context.supabase.from("milestones").select("*, contracts(freelancer_id)").eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    const contract = (m as any).contracts as { freelancer_id: string };
    if (contract.freelancer_id !== context.userId) throw new Error("Only the freelancer can submit");
    if (m.status !== "funded") throw new Error("Milestone not funded yet");
    const { error } = await context.supabase.from("milestones").update({
      status: "submitted",
      submission_note: data.note || null,
      submitted_at: new Date().toISOString(),
    }).eq("id", m.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const approveMilestone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: m } = await context.supabase.from("milestones").select("*, contracts(client_id, freelancer_id)").eq("id", data.milestone_id).single();
    if (!m) throw new Error("Not found");
    const contract = (m as any).contracts as { client_id: string; freelancer_id: string };
    if (contract.client_id !== context.userId) throw new Error("Only the client can approve");
    if (m.status !== "submitted") throw new Error("Milestone not submitted");

    const amount = Number(m.amount);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    // TRINE charges the 5% platform fee to the client at funding.
    // The freelancer receives the full milestone amount at release.
    const freelancerFee = 0;
    const payout = amount;

    const now = new Date().toISOString();
    await context.supabase.from("milestones").update({
      status: "released", approved_at: now, released_at: now,
    }).eq("id", m.id);
    const { data: latest } = await db.from("milestone_submissions").select("id")
      .eq("milestone_id", m.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (latest) await db.from("milestone_submissions").update({ status: "approved", reviewed_at: now }).eq("id", latest.id);
    await db.rpc("notify_user", { _user_id: contract.freelancer_id, _kind: "milestone_released", _title: "Work approved — payment released", _body: m.title, _link: `/contracts/${m.contract_id}` });

    await bumpWallet(db, contract.client_id, m.currency, { in_escrow: -amount });
    await bumpWallet(db, contract.freelancer_id, m.currency, { available: payout });

    await db.from("transactions").insert([
      { user_id: contract.freelancer_id, contract_id: m.contract_id, milestone_id: m.id, kind: "escrow_release", amount: payout, currency: m.currency, note: "Milestone released" },
      { user_id: contract.freelancer_id, contract_id: m.contract_id, milestone_id: m.id, kind: "commission_freelancer", amount: 0, currency: m.currency, note: "0% freelancer platform commission — client pays 5% platform fee" },
    ]);
    return { ok: true, payout };
  });

export const openDispute = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid(), reason: z.string().min(10).max(2000) }).parse(i))
  .handler(async ({ data, context }) => {
    await context.supabase.from("milestones").update({ status: "disputed" }).eq("id", data.milestone_id);
    const { error } = await context.supabase.from("disputes").insert({
      milestone_id: data.milestone_id,
      opened_by: context.userId,
      reason: data.reason,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getMyWallet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const [{ data: wallets, error: walletsError }, { data: txs, error: transactionsError }] = await Promise.all([
      db.from("wallets").select("user_id, currency, available, in_escrow, updated_at").eq("user_id", context.userId),
      db.from("transactions")
        .select("id, user_id, kind, amount, currency, note, payment_method, reference, created_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (walletsError) throw new Error(walletsError.message);
    if (transactionsError) throw new Error(transactionsError.message);
    return {
      wallets: (wallets ?? []).map((w: any) => ({ ...w, available: Number(w.available), in_escrow: Number(w.in_escrow) })),
      transactions: (txs ?? []).map((tx: any) => ({ ...tx, amount: Number(tx.amount) })),
    };
  });


// ============ PRIVATE CONTRACT VIDEO MEETINGS (DAILY) ============
function dailyApiKey() {
  const key = process.env.DAILY_API_KEY;
  if (!key) throw new Error("Video meetings are not configured yet. Add the DAILY_API_KEY secret in Lovable Cloud.");
  return key;
}

async function dailyRequest(path: string, method: string, body?: Record<string, unknown>) {
  const response = await fetch(`https://api.daily.co/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${dailyApiKey()}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Daily API request failed:", response.status, result);
    throw new Error("The video meeting service could not complete this request. Please try again.");
  }
  return result;
}

async function requireContractParty(contractId: string, userId: string) {
  const db = await admin();
  const { data: contract, error } = await db.from("contracts")
    .select("id, client_id, freelancer_id, status")
    .eq("id", contractId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!contract || ![contract.client_id, contract.freelancer_id].includes(userId)) {
    throw new Error("Contract not found or access denied.");
  }
  return { db, contract };
}

export const getActiveContractVideoMeeting = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ contract_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db } = await requireContractParty(data.contract_id, context.userId);
    const { data: meeting, error } = await db.from("contract_video_meetings")
      .select("id, created_by, status, expires_at, created_at")
      .eq("contract_id", data.contract_id)
      .eq("status", "active")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!meeting) return null;
    if (new Date(meeting.expires_at).getTime() <= Date.now()) {
      await db.from("contract_video_meetings").update({ status: "expired", ended_at: new Date().toISOString() }).eq("id", meeting.id);
      return null;
    }
    return meeting;
  });

export const createContractVideoMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ contract_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { db, contract } = await requireContractParty(data.contract_id, context.userId);
    if (contract.status !== "active") throw new Error("Video meetings are available for active contracts only.");
    const { data: existing, error: existingError } = await db.from("contract_video_meetings")
      .select("id, expires_at").eq("contract_id", contract.id).eq("status", "active").maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing && new Date(existing.expires_at).getTime() > Date.now()) {
      throw new Error("There is already an active video meeting for this contract.");
    }
    if (existing) {
      await db.from("contract_video_meetings").update({ status: "expired", ended_at: new Date().toISOString() }).eq("id", existing.id);
    }

    const roomName = `trine-contract-${contract.id.slice(0, 8)}-${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const room = await dailyRequest("/rooms", "POST", {
      name: roomName,
      privacy: "private",
      properties: {
        exp: Math.floor(expiresAt.getTime() / 1000),
        eject_at_room_exp: true,
        enable_recording: false,
        enable_prejoin_ui: true,
        enable_screenshare: true,
      },
    });
    if (!room?.url || !room?.name) throw new Error("The video meeting service returned an invalid room.");
    const { data: meeting, error: insertError } = await db.from("contract_video_meetings").insert({
      contract_id: contract.id,
      created_by: context.userId,
      daily_room_name: room.name,
      daily_room_url: room.url,
      expires_at: expiresAt.toISOString(),
      status: "active",
    }).select("id, created_by, status, expires_at, created_at").single();
    if (insertError) {
      await dailyRequest(`/rooms/${encodeURIComponent(room.name)}`, "DELETE").catch(() => null);
      throw new Error(insertError.message);
    }

    const otherUserId = context.userId === contract.client_id ? contract.freelancer_id : contract.client_id;
    await db.rpc("notify_user", {
      _user_id: otherUserId,
      _kind: "system",
      _title: "Video meeting started",
      _body: "Your contract partner has opened a private video meeting. Join from your contract page.",
      _link: `/contracts/${contract.id}`,
    }).catch((error: unknown) => console.warn("Could not send video meeting notification:", error));
    return meeting;
  });

export const joinContractVideoMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ meeting_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: meeting, error } = await db.from("contract_video_meetings")
      .select("id, contract_id, created_by, daily_room_name, daily_room_url, status, expires_at")
      .eq("id", data.meeting_id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!meeting || meeting.status !== "active" || new Date(meeting.expires_at).getTime() <= Date.now()) {
      throw new Error("This video meeting has ended or expired.");
    }
    const { contract } = await requireContractParty(meeting.contract_id, context.userId);
    if (contract.status !== "active") throw new Error("This contract is no longer active.");
    const { data: profile } = await db.from("profiles").select("display_name").eq("id", context.userId).maybeSingle();
    const userName = (profile?.display_name || "TRINE user").slice(0, 80);
    const token = await dailyRequest("/meeting-tokens", "POST", {
      properties: {
        room_name: meeting.daily_room_name,
        user_id: context.userId,
        user_name: userName,
        is_owner: meeting.created_by === context.userId,
        exp: Math.min(Math.floor(new Date(meeting.expires_at).getTime() / 1000), Math.floor(Date.now() / 1000) + 60 * 60),
      },
    });
    if (!token?.token) throw new Error("The video meeting service did not issue an access token.");
    return { room_url: meeting.daily_room_url, token: token.token };
  });

export const endContractVideoMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ meeting_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: meeting, error } = await db.from("contract_video_meetings")
      .select("id, contract_id, daily_room_name, status")
      .eq("id", data.meeting_id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!meeting || meeting.status !== "active") throw new Error("This video meeting is no longer active.");
    await requireContractParty(meeting.contract_id, context.userId);
    const { error: updateError } = await db.from("contract_video_meetings")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("id", meeting.id).eq("status", "active");
    if (updateError) throw new Error(updateError.message);
    await dailyRequest(`/rooms/${encodeURIComponent(meeting.daily_room_name)}`, "DELETE").catch((error: unknown) => {
      console.warn("Could not delete Daily room after ending meeting:", error);
    });
    return { ok: true };
  });
