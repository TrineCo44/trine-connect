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
