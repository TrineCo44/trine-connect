import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

async function notify(db: any, user: string, kind: string, title: string, body: string | null, link: string) {
  await db.rpc("notify_user", { _user_id: user, _kind: kind, _title: title, _body: body, _link: link });
}

function isSafeDeliverablePath(path: string, milestoneId: string) {
  const prefix = `${milestoneId}/`;
  if (!path.startsWith(prefix)) return false;
  const filename = path.slice(prefix.length);
  return filename.length > 0 && !filename.includes("/") && !filename.includes("\\") && !filename.includes("..");
}

async function loadMilestone(ctx: any, id: string) {
  const { data: m } = await ctx.supabase
    .from("milestones").select("*, contracts(id, client_id, freelancer_id)").eq("id", id).maybeSingle();
  if (!m) throw new Error("Milestone not found");
  return { m, c: (m as any).contracts as { id: string; client_id: string; freelancer_id: string } };
}

// ============ WORK SUBMISSION ============
export const getDeliveryUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid(), name: z.string().min(1).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    const { m, c } = await loadMilestone(context, data.milestone_id);
    if (c.freelancer_id !== context.userId) throw new Error("Only the freelancer can upload deliverables");
    const safe = data.name.replace(/[^\w.\-]+/g, "_").replace(/\.\.+/g, ".").slice(-120);
    const path = `${m.id}/${crypto.randomUUID()}-${safe}`;
    const db = await admin();
    const { data: signed, error } = await db.storage.from("deliverables").createSignedUploadUrl(path);
    if (error) throw new Error(error.message);
    return { path, token: signed.token as string };
  });

const fileSchema = z.object({ path: z.string().min(1), name: z.string().max(200), size: z.number().int().nonnegative() });

export const submitWork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    milestone_id: z.string().uuid(),
    note: z.string().trim().min(5, "Describe what you delivered").max(4000),
    links: z.array(z.string().trim().url()).max(10).default([]),
    files: z.array(fileSchema).max(10).default([]),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { m, c } = await loadMilestone(context, data.milestone_id);
    if (c.freelancer_id !== context.userId) throw new Error("Only the freelancer can submit work");
    if (m.status !== "funded") throw new Error("This milestone isn't waiting for work right now");
    if (data.files.some((f) => !isSafeDeliverablePath(f.path, m.id))) throw new Error("Invalid file");
    const db = await admin();
    const now = new Date().toISOString();
    const { error } = await db.from("milestone_submissions").insert({
      milestone_id: m.id, freelancer_id: context.userId, round: (m.revision_count ?? 0) + 1,
      note: data.note, links: data.links, files: data.files,
    });
    if (error) throw new Error(error.message);
    await db.from("milestones").update({ status: "submitted", submission_note: data.note, submitted_at: now }).eq("id", m.id);
    await notify(db, c.client_id, "milestone_delivered", "Work submitted for review", `Milestone: ${m.title}`, `/contracts/${c.id}`);
    return { ok: true };
  });

export const requestChanges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ milestone_id: z.string().uuid(), feedback: z.string().trim().min(10, "Explain what needs to change").max(4000) }).parse(i))
  .handler(async ({ data, context }) => {
    const { m, c } = await loadMilestone(context, data.milestone_id);
    if (c.client_id !== context.userId) throw new Error("Only the client can request changes");
    if (m.status !== "submitted") throw new Error("Nothing to review on this milestone");
    const db = await admin();
    const now = new Date().toISOString();
    const { data: latest } = await db.from("milestone_submissions").select("id")
      .eq("milestone_id", m.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (latest) await db.from("milestone_submissions").update({ status: "changes_requested", client_feedback: data.feedback, reviewed_at: now }).eq("id", latest.id);
    await db.from("milestones").update({ status: "funded", revision_count: (m.revision_count ?? 0) + 1 }).eq("id", m.id);
    await notify(db, c.freelancer_id, "system", "Changes requested", `Milestone: ${m.title}`, `/contracts/${c.id}`);
    return { ok: true };
  });

export const listSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ contract_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: ms } = await context.supabase.from("milestones").select("id").eq("contract_id", data.contract_id);
    const ids = (ms ?? []).map((x) => x.id);
    if (!ids.length) return [];
    const { data: subs, error } = await (context.supabase as any).from("milestone_submissions")
      .select("*").in("milestone_id", ids).order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const paths = (subs ?? []).flatMap((s: any) =>
      (s.files ?? [])
        .filter((f: any) => typeof f.path === "string" && isSafeDeliverablePath(f.path, s.milestone_id))
        .map((f: any) => f.path),
    );
    const urlBy = new Map<string, string>();
    if (paths.length) {
      const db = await admin();
      const { data: urls } = await db.storage.from("deliverables").createSignedUrls(paths, 300);
      (urls ?? []).forEach((u: any) => u.signedUrl && urlBy.set(u.path, u.signedUrl));
    }
    return (subs ?? []).map((s: any) => ({
      id: s.id as string, milestone_id: s.milestone_id as string, round: s.round as number, note: s.note as string | null,
      links: (s.links ?? []) as string[], status: s.status as string, client_feedback: s.client_feedback as string | null,
      created_at: s.created_at as string,
      files: (s.files ?? []).map((f: any) => ({ name: f.name as string, size: f.size as number, url: urlBy.get(f.path) ?? null })),
    }));
  });

// ============ INVITATIONS & HIRE NOW ============
export const myOpenJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("jobs").select("id, title")
      .eq("client_id", context.userId).eq("status", "open").order("created_at", { ascending: false });
    return data ?? [];
  });

export const sendInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("invite"), freelancer_id: z.string().uuid(), job_id: z.string().uuid(), message: z.string().trim().max(2000).optional() }),
    z.object({
      kind: z.literal("offer"), freelancer_id: z.string().uuid(),
      title: z.string().trim().min(3).max(200), message: z.string().trim().min(10, "Describe the work").max(4000),
      amount: z.number().min(5).max(100000), delivery_days: z.number().int().min(1).max(365),
    }),
  ]).parse(i))
  .handler(async ({ data, context }) => {
    if (data.freelancer_id === context.userId) throw new Error("You can't hire yourself");
    const db = await admin();
    let row: any;
    if (data.kind === "invite") {
      const { data: job } = await context.supabase.from("jobs").select("id, title, client_id, status").eq("id", data.job_id).maybeSingle();
      if (!job || job.client_id !== context.userId || job.status !== "open") throw new Error("Pick one of your open jobs");
      const { data: dup } = await db.from("job_invitations").select("id").eq("job_id", job.id).eq("freelancer_id", data.freelancer_id).eq("status", "pending").maybeSingle();
      if (dup) throw new Error("Already invited to this job");
      row = { client_id: context.userId, freelancer_id: data.freelancer_id, kind: "invite", job_id: job.id, title: job.title, message: data.message || null };
    } else {
      row = { client_id: context.userId, freelancer_id: data.freelancer_id, kind: "offer", title: data.title, message: data.message, amount: data.amount, currency: "USD", delivery_days: data.delivery_days };
    }
    const { error } = await db.from("job_invitations").insert(row);
    if (error) throw new Error(error.message);
    await notify(db, data.freelancer_id, "system", data.kind === "invite" ? "You're invited to a job" : "You received a direct offer", row.title, "/invitations");
    return { ok: true };
  });

export const myInvitations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any).from("job_invitations").select("*")
      .or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    const visible = (data ?? []).filter((r: any) => r.client_id === context.userId || r.status !== "withdrawn");
    const ids = [...new Set(visible.flatMap((r: any) => [r.client_id, r.freelancer_id]))] as string[];
    const db = await admin();
    const { data: ps } = ids.length ? await db.from("profiles").select("id, display_name, avatar_url").in("id", ids) : { data: [] as any[] };
    const by = new Map((ps ?? []).map((p: any) => [p.id, p]));
    return visible.map((r: any) => ({
      ...r, amount: r.amount == null ? null : Number(r.amount),
      direction: r.freelancer_id === context.userId ? "received" : "sent",
      other: by.get(r.freelancer_id === context.userId ? r.client_id : r.freelancer_id) ?? null,
    }));
  });

export const respondInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), accept: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: inv } = await db.from("job_invitations").select("*").eq("id", data.id).maybeSingle();
    if (!inv || inv.freelancer_id !== context.userId) throw new Error("Invitation not found");
    if (inv.status !== "pending") throw new Error("Already answered");
    const now = new Date().toISOString();
    if (!data.accept) {
      await db.from("job_invitations").update({ status: "declined", responded_at: now }).eq("id", inv.id);
      await notify(db, inv.client_id, "system", "Invitation declined", inv.title, "/invitations");
      return { ok: true, job_id: null, contract_id: null };
    }
    if (inv.kind === "invite") {
      await db.from("job_invitations").update({ status: "accepted", responded_at: now }).eq("id", inv.id);
      await notify(db, inv.client_id, "system", "Invitation accepted — proposal coming", inv.title, `/jobs/${inv.job_id}`);
      return { ok: true, job_id: inv.job_id as string, contract_id: null };
    }
    const deadline = new Date(Date.now() + (inv.delivery_days ?? 7) * 86400000).toISOString().slice(0, 10);
    const { data: job, error: jErr } = await db.from("jobs").insert({
      client_id: inv.client_id, title: inv.title, description: inv.message ?? inv.title, category: "Direct hire",
      skills_required: [], budget_type: "fixed", budget_min: inv.amount, budget_max: inv.amount, currency: "USD",
      deadline, status: "in_progress",
    }).select("id").single();
    if (jErr) throw new Error(jErr.message);
    const { data: contract, error: cErr } = await db.from("contracts").insert({
      job_id: job.id, client_id: inv.client_id, freelancer_id: inv.freelancer_id,
      total_amount: inv.amount, currency: "USD", status: "active", terms: inv.message,
    }).select("id").single();
    if (cErr) throw new Error(cErr.message);
    await db.from("milestones").insert({ contract_id: contract.id, title: inv.title, amount: inv.amount, currency: "USD", due_date: deadline, position: 1 });
    await db.from("job_invitations").update({ status: "accepted", responded_at: now, job_id: job.id, contract_id: contract.id }).eq("id", inv.id);
    await notify(db, inv.client_id, "proposal_accepted", "Offer accepted — fund the milestone to start", inv.title, `/contracts/${contract.id}`);
    return { ok: true, job_id: job.id as string, contract_id: contract.id as string };
  });

export const withdrawInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { error } = await db.from("job_invitations").update({ status: "withdrawn", responded_at: new Date().toISOString() })
      .eq("id", data.id).eq("client_id", context.userId).eq("status", "pending");
    if (error) throw new Error(error.message);
    return { ok: true };
  });
