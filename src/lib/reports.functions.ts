import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const REASONS = ["fake_profile", "scam", "inappropriate", "spam", "other"] as const;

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

export const createReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    reported_user_id: z.string().uuid().nullish(),
    reported_job_id: z.string().uuid().nullish(),
    reason: z.enum(REASONS),
    note: z.string().trim().max(2000).optional(),
  }).refine((v) => !!v.reported_user_id !== !!v.reported_job_id, {
    message: "Report exactly one target",
  }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.reported_user_id === context.userId) throw new Error("You cannot report yourself");
    const { error } = await context.supabase.from("reports").insert({
      reporter_id: context.userId,
      reported_user_id: data.reported_user_id ?? null,
      reported_job_id: data.reported_job_id ?? null,
      reason: data.reason,
      note: data.note || null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    status: z.enum(["open", "reviewed", "dismissed"]).default("open"),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: rows, error } = await db.from("reports")
      .select("*, job:jobs(id, title)")
      .eq("status", data.status)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    const userIds = [...new Set((rows ?? []).flatMap((r: any) =>
      [r.reporter_id, r.reported_user_id]).filter(Boolean))];
    const { data: profiles } = userIds.length
      ? await db.from("profiles").select("id, display_name, avatar_url, trust_score").in("id", userIds)
      : { data: [] as any[] };
    const byId = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    return (rows ?? []).map((r: any) => ({
      ...r,
      reporter: byId.get(r.reporter_id) ?? null,
      reported_user: r.reported_user_id ? byId.get(r.reported_user_id) ?? null : null,
    }));
  });

export const adminUpdateReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    report_id: z.string().uuid(),
    status: z.enum(["reviewed", "dismissed", "open"]),
    admin_note: z.string().trim().max(2000).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { error } = await db.from("reports").update({
      status: data.status,
      admin_note: data.admin_note || null,
      reviewed_by: context.userId,
      reviewed_at: new Date().toISOString(),
    }).eq("id", data.report_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListFlaggedMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: flags, error } = await db.from("flagged_messages")
      .select("id, message_id, thread_id, sender_id, reasons, status, admin_note, reviewed_at, created_at")
      .in("status", ["open", "warned", "frozen"])
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    if (!flags?.length) return [];

    const messageIds = flags.map((flag: any) => flag.message_id);
    const senderIds = [...new Set(flags.map((flag: any) => flag.sender_id))] as string[];
    const [{ data: messages, error: messagesError }, { data: profiles, error: profilesError }, { data: history, error: historyError }] = await Promise.all([
      db.from("messages").select("id, body, created_at").in("id", messageIds),
      db.from("profiles").select("id, display_name, account_frozen").in("id", senderIds),
      db.from("flagged_messages").select("sender_id").in("sender_id", senderIds)
        .gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString()),
    ]);
    if (messagesError) throw new Error(messagesError.message);
    if (profilesError) throw new Error(profilesError.message);
    if (historyError) throw new Error(historyError.message);

    const byMessage = new Map((messages ?? []).map((message: any) => [message.id, message]));
    const byProfile = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
    const attempts = new Map<string, number>();
    for (const item of history ?? []) attempts.set(item.sender_id, (attempts.get(item.sender_id) ?? 0) + 1);
    return flags.map((flag: any) => ({
      ...flag,
      message: byMessage.get(flag.message_id) ?? null,
      sender: byProfile.get(flag.sender_id) ?? null,
      attempts_30d: attempts.get(flag.sender_id) ?? 0,
    }));
  });

export const adminUpdateFlaggedMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    flag_id: z.string().uuid(),
    action: z.enum(["warn", "freeze", "dismiss", "unfreeze"]),
    admin_note: z.string().trim().max(2000).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const db = await admin();
    const { data: flag, error: flagError } = await db.from("flagged_messages")
      .select("id, sender_id, status")
      .eq("id", data.flag_id)
      .maybeSingle();
    if (flagError) throw new Error(flagError.message);
    if (!flag) throw new Error("Flagged message not found");
    if (flag.status === "dismissed") throw new Error("This moderation item is already closed");
    if (flag.status === "frozen" && data.action === "dismiss") {
      throw new Error("Unfreeze the account before closing this moderation item");
    }

    if (data.action === "freeze" || data.action === "unfreeze") {
      const { error } = await db.from("profiles")
        .update({ account_frozen: data.action === "freeze" })
        .eq("id", flag.sender_id);
      if (error) throw new Error(error.message);
    }

    const status = data.action === "freeze" ? "frozen"
      : data.action === "warn" ? "warned"
        : "dismissed";
    const { error: updateError } = await db.from("flagged_messages")
      .update({
        status,
        admin_note: data.admin_note || null,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", flag.id)
      .neq("status", "dismissed");
    if (updateError) throw new Error(updateError.message);

    if (data.action === "warn") {
      const { error: notificationError } = await db.rpc("notify_user", {
        _user_id: flag.sender_id,
        _kind: "system",
        _title: "Please keep communication and payments on Trine",
        _body: data.admin_note || "A recent message was flagged for sharing contact or off-platform payment details.",
        _link: "/messages",
      });
      if (notificationError) throw new Error(notificationError.message);
    }
    return { ok: true, status };
  });
