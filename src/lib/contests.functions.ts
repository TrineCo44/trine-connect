import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

export const listOpenContests = createServerFn({ method: "GET" })
  .handler(async () => {
    const db = await admin();
    const { data: contests, error } = await db.from("design_contests")
      .select("id, client_id, title, brief, category, prize_amount, currency, deadline, status, created_at")
      .in("status", ["open", "awarded"])
      .order("deadline", { ascending: true }).limit(100);
    if (error) throw new Error(error.message);
    const clientIds = [...new Set((contests ?? []).map((contest: any) => contest.client_id))];
    const [{ data: profiles, error: profileError }, { data: entries, error: entriesError }] = await Promise.all([
      clientIds.length ? db.from("profiles").select("id, display_name, avatar_url").in("id", clientIds) : { data: [], error: null },
      (contests ?? []).length ? db.from("contest_submissions").select("contest_id").in("contest_id", (contests ?? []).map((c: any) => c.id)) : { data: [], error: null },
    ]);
    if (profileError) throw new Error(profileError.message);
    if (entriesError) throw new Error(entriesError.message);
    const profileById = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const countByContest = new Map<string, number>();
    for (const entry of entries ?? []) countByContest.set(entry.contest_id, (countByContest.get(entry.contest_id) ?? 0) + 1);
    return (contests ?? []).map((contest: any) => ({
      ...contest,
      client: profileById.get(contest.client_id) ?? null,
      submission_count: countByContest.get(contest.id) ?? 0,
      entries_closed: contest.status !== "open" || new Date(contest.deadline).getTime() <= Date.now(),
    }));
  });

export const getPublicDesignContest = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: contest, error } = await db.from("design_contests")
      .select("id, client_id, title, brief, category, prize_amount, currency, deadline, status, created_at")
      .eq("id", data.id).in("status", ["open", "awarded"]).maybeSingle();
    if (error) throw new Error(error.message);
    if (!contest) return null;
    const { data: client, error: clientError } = await db.from("profiles")
      .select("id, display_name, avatar_url").eq("id", contest.client_id).maybeSingle();
    if (clientError) throw new Error(clientError.message);
    return { ...contest, client };
  });

export const getDesignContest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: contest, error } = await db.from("design_contests")
      .select("id, client_id, title, brief, category, prize_amount, currency, deadline, status, winner_submission_id, created_at")
      .eq("id", data.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!contest) return null;
    const isClient = contest.client_id === context.userId;
    const query = db.from("contest_submissions")
      .select("id, contest_id, freelancer_id, title, description, work_url, status, created_at")
      .eq("contest_id", data.id).order("created_at", { ascending: true });
    const { data: submissions, error: submissionsError } = isClient
      ? await query
      : await query.eq("freelancer_id", context.userId);
    if (submissionsError) throw new Error(submissionsError.message);
    const freelancerIds = [...new Set((submissions ?? []).map((s: any) => s.freelancer_id))];
    const { data: profiles, error: profilesError } = freelancerIds.length
      ? await db.from("profiles").select("id, display_name, avatar_url").in("id", freelancerIds)
      : { data: [], error: null };
    if (profilesError) throw new Error(profilesError.message);
    const byId = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    return {
      ...contest,
      is_client: isClient,
      submissions: (submissions ?? []).map((submission: any) => ({
        ...submission,
        freelancer: byId.get(submission.freelancer_id) ?? null,
      })),
    };
  });

export const createDesignContest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    title: z.string().trim().min(5).max(140),
    brief: z.string().trim().min(30).max(5000),
    category: z.string().trim().min(1).max(100),
    prize_amount: z.number().min(5).max(100000),
    deadline: z.string().datetime(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: hasClientRole, error: roleError } = await db.rpc("has_role", {
      _user_id: context.userId,
      _role: "client",
    });
    if (roleError) throw new Error(roleError.message);
    if (!hasClientRole) throw new Error("Switch to Client mode before publishing a design contest.");
    const { data: id, error } = await db.rpc("create_design_contest", {
      _client_id: context.userId,
      _title: data.title,
      _brief: data.brief,
      _category: data.category,
      _prize: data.prize_amount,
      _deadline: data.deadline,
    });
    if (error) throw new Error(error.message);
    return { id: id as string };
  });

export const submitDesignContestEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    contest_id: z.string().uuid(),
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(2000),
    work_url: z.string().url().max(1000).refine((value) => value.startsWith("https://") || value.startsWith("http://"), "Use a valid http or https link"),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: hasFreelancerRole, error: roleError } = await db.rpc("has_role", {
      _user_id: context.userId,
      _role: "freelancer",
    });
    if (roleError) throw new Error(roleError.message);
    if (!hasFreelancerRole) throw new Error("Switch to Freelancer mode before submitting a contest entry.");
    const { error: profileError } = await db.from("freelancer_profiles").upsert(
      { user_id: context.userId }, { onConflict: "user_id" },
    );
    if (profileError) throw new Error(profileError.message);
    const { data: id, error } = await db.rpc("submit_design_contest_entry", {
      _freelancer_id: context.userId,
      _contest_id: data.contest_id,
      _title: data.title,
      _description: data.description,
      _work_url: data.work_url,
    });
    if (error) throw new Error(error.message);
    return { id: id as string };
  });

export const chooseDesignContestWinner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    contest_id: z.string().uuid(),
    submission_id: z.string().uuid(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: result, error } = await db.rpc("choose_design_contest_winner", {
      _client_id: context.userId,
      _contest_id: data.contest_id,
      _submission_id: data.submission_id,
    });
    if (error) throw new Error(error.message);
    return result as { winner_id: string; payout: number; fee: number };
  });

export const cancelDesignContest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ contest_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { error } = await db.rpc("cancel_design_contest", {
      _client_id: context.userId,
      _contest_id: data.contest_id,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
