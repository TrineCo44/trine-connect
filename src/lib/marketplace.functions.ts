import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const CURRENCIES = ["EGP", "USD", "AED", "SAR", "KES", "NGN"] as const;

function serverPublicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

// ============ PUBLIC ============
export const listOpenJobs = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({
    q: z.string().optional(),
    category: z.string().optional(),
    budget_min: z.number().min(0).nullable().optional(),
    budget_max: z.number().min(0).nullable().optional(),
    sort: z.enum(["newest", "budget_desc", "budget_asc"]).optional(),
  }).parse(i ?? {}))
  .handler(async ({ data }) => {
    const sb = serverPublicClient();
    const sort = data.sort ?? "newest";
    let q = sb
      .from("jobs")
      .select("id, title, description, category, skills_required, budget_type, budget_min, budget_max, currency, deadline, status, proposal_count, created_at, client_id")
      .eq("status", "open")
      .limit(60);
    if (sort === "newest") q = q.order("created_at", { ascending: false });
    else q = q.order("budget_max", { ascending: sort === "budget_asc", nullsFirst: false });
    if (data.category && data.category !== "all") q = q.eq("category", data.category);
    if (data.q) q = q.ilike("title", `%${data.q}%`);
    if (typeof data.budget_min === "number") q = q.gte("budget_max", data.budget_min);
    if (typeof data.budget_max === "number") q = q.lte("budget_min", data.budget_max);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);

    const clientIds = [...new Set((rows ?? []).map((r) => r.client_id))];
    const { data: profiles } = clientIds.length
      ? await sb.from("profiles").select("id, display_name, avatar_url").in("id", clientIds)
      : { data: [] as { id: string; display_name: string; avatar_url: string | null }[] };
    const byId = new Map(profiles?.map((p) => [p.id, p]) ?? []);
    return (rows ?? []).map((j) => ({ ...j, client: byId.get(j.client_id) ?? null }));
  });

export const getJob = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const sb = serverPublicClient();
    const { data: job, error } = await sb
      .from("jobs")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!job) return null;
    const { data: client } = await sb.from("profiles").select("id, display_name, avatar_url, country, verification").eq("id", job.client_id).maybeSingle();
    return { ...job, client };
  });

export const listFreelancers = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ q: z.string().optional() }).parse(i ?? {}))
  .handler(async ({ data }) => {
    const sb = serverPublicClient();
    const { data: rows, error } = await sb
      .from("freelancer_profiles")
      .select("user_id, bio, skills, hourly_rate, hourly_rate_currency, rating_avg, rating_count, completed_contracts")
      .order("rating_avg", { ascending: false })
      .limit(60);
    if (error) throw new Error(error.message);
    const ids = (rows ?? []).map((r) => r.user_id);
    const { data: profiles } = ids.length
      ? await sb.from("profiles").select("id, display_name, avatar_url, headline, country, verification").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map(profiles?.map((p) => [p.id, p]) ?? []);
    let out = (rows ?? []).map((f) => ({ ...f, profile: byId.get(f.user_id) ?? null }));
    if (data.q) {
      const q = data.q.toLowerCase();
      out = out.filter((f) =>
        f.skills?.some((s) => s.toLowerCase().includes(q)) ||
        f.profile?.display_name?.toLowerCase().includes(q) ||
        f.profile?.headline?.toLowerCase().includes(q),
      );
    }
    return out;
  });

// ============ AUTH: ROLES + PROFILE ============
export const getMyRoles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return data?.map((r) => r.role) ?? [];
  });

export const addRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ role: z.enum(["client", "freelancer"]) }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("user_roles")
      .upsert({ user_id: context.userId, role: data.role }, { onConflict: "user_id,role" });
    if (error) throw new Error(error.message);
    if (data.role === "freelancer") {
      await context.supabase.from("freelancer_profiles").upsert({ user_id: context.userId }, { onConflict: "user_id" });
    }
    return { ok: true };
  });

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: profile }, { data: freelancer }, { data: roles }] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id, display_name, avatar_url, headline, country, language, verification, id_verified, trust_score, referral_code, created_at, updated_at")
        .eq("id", context.userId)
        .maybeSingle(),
      context.supabase.from("freelancer_profiles").select("*").eq("user_id", context.userId).maybeSingle(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    ]);
    return { profile, freelancer, roles: roles?.map((r) => r.role) ?? [] };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    display_name: z.string().min(1).max(100),
    headline: z.string().max(200).optional().nullable(),
    country: z.string().max(80).optional().nullable(),
    language: z.string().max(8).optional(),
    bio: z.string().max(2000).optional().nullable(),
    skills: z.array(z.string()).max(30).optional(),
    hourly_rate: z.number().min(0).max(100000).optional().nullable(),
    hourly_rate_currency: z.enum(CURRENCIES).optional(),
    portfolio_urls: z.array(z.string()).max(20).optional(),
    years_experience: z.number().int().min(0).max(80).optional().nullable(),
    languages: z.array(z.string()).max(10).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("profiles").update({
      display_name: data.display_name,
      headline: data.headline ?? null,
      country: data.country ?? null,
      language: data.language ?? undefined,
    }).eq("id", context.userId);
    if (error) throw new Error(error.message);
    const { data: hasF } = await context.supabase.from("freelancer_profiles").select("user_id").eq("user_id", context.userId).maybeSingle();
    if (hasF) {
      const { error: fErr } = await context.supabase.from("freelancer_profiles").update({
        bio: data.bio ?? null,
        skills: data.skills ?? [],
        hourly_rate: data.hourly_rate ?? null,
        hourly_rate_currency: data.hourly_rate_currency ?? "EGP",
        portfolio_urls: data.portfolio_urls ?? [],
        years_experience: data.years_experience ?? null,
        languages: data.languages ?? [],
      }).eq("user_id", context.userId);
      if (fErr) throw new Error(fErr.message);
    }
    return { ok: true };
  });

// ============ JOBS ============
export const createJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    title: z.string().min(3).max(140),
    description: z.string().min(20).max(6000),
    category: z.string().min(1).max(80),
    skills_required: z.array(z.string()).max(20),
    budget_type: z.enum(["fixed", "hourly", "milestone"]),
    budget_min: z.number().min(0),
    budget_max: z.number().min(0),
    currency: z.enum(CURRENCIES),
    deadline: z.string().nullable().optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    // Ensure user has client role (issued server-side; users cannot self-assign roles)
    {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("user_roles").upsert({ user_id: context.userId, role: "client" }, { onConflict: "user_id,role" });
    }
    const { data: row, error } = await context.supabase.from("jobs").insert({
      client_id: context.userId,
      title: data.title,
      description: data.description,
      category: data.category,
      skills_required: data.skills_required,
      budget_type: data.budget_type,
      budget_min: data.budget_min,
      budget_max: data.budget_max,
      currency: data.currency,
      deadline: data.deadline || null,
    }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const myJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("jobs")
      .select("id, title, status, currency, budget_min, budget_max, proposal_count, created_at")
      .eq("client_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// ============ PROPOSALS ============
export const submitProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    job_id: z.string().uuid(),
    cover_letter: z.string().min(20).max(4000),
    bid_amount: z.number().min(1),
    currency: z.enum(CURRENCIES),
    delivery_days: z.number().int().min(1).max(365),
  }).parse(i))
  .handler(async ({ data, context }) => {
    {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("user_roles").upsert({ user_id: context.userId, role: "freelancer" }, { onConflict: "user_id,role" });
    }
    await context.supabase.from("freelancer_profiles").upsert({ user_id: context.userId }, { onConflict: "user_id" });
    const { error } = await context.supabase.from("proposals").insert({
      job_id: data.job_id,
      freelancer_id: context.userId,
      cover_letter: data.cover_letter,
      bid_amount: data.bid_amount,
      currency: data.currency,
      delivery_days: data.delivery_days,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listProposalsForJob = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ job_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("proposals")
      .select("id, freelancer_id, cover_letter, bid_amount, currency, delivery_days, status, created_at")
      .eq("job_id", data.job_id)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = [...new Set((rows ?? []).map((r) => r.freelancer_id))];
    const { data: profiles } = ids.length
      ? await context.supabase.from("profiles").select("id, display_name, avatar_url, verification, trust_score, id_verified").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map(profiles?.map((p) => [p.id, p]) ?? []);
    return (rows ?? []).map((p) => ({ ...p, freelancer: byId.get(p.freelancer_id) ?? null }));
  });

export const myProposals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: rows, error } = await context.supabase
      .from("proposals")
      .select("id, job_id, bid_amount, currency, delivery_days, status, created_at")
      .eq("freelancer_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const jobIds = [...new Set((rows ?? []).map((r) => r.job_id))];
    const { data: jobs } = jobIds.length
      ? await context.supabase.from("jobs").select("id, title, status").in("id", jobIds)
      : { data: [] as any[] };
    const byId = new Map(jobs?.map((j) => [j.id, j]) ?? []);
    return (rows ?? []).map((p) => ({ ...p, job: byId.get(p.job_id) ?? null }));
  });

export const acceptProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ proposal_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // Load proposal + job
    const { data: proposal, error: pErr } = await context.supabase
      .from("proposals").select("*").eq("id", data.proposal_id).single();
    if (pErr) throw new Error(pErr.message);
    const { data: job, error: jErr } = await context.supabase
      .from("jobs").select("*").eq("id", proposal.job_id).single();
    if (jErr) throw new Error(jErr.message);
    if (job.client_id !== context.userId) throw new Error("Not authorized");

    // Create contract with one initial milestone equal to bid
    const { data: contract, error: cErr } = await context.supabase.from("contracts").insert({
      job_id: job.id,
      proposal_id: proposal.id,
      client_id: job.client_id,
      freelancer_id: proposal.freelancer_id,
      total_amount: proposal.bid_amount,
      currency: proposal.currency,
      terms: `Delivery in ${proposal.delivery_days} days`,
    }).select("id").single();
    if (cErr) throw new Error(cErr.message);

    await context.supabase.from("milestones").insert({
      contract_id: contract.id,
      title: job.title,
      description: "Full project delivery",
      amount: proposal.bid_amount,
      currency: proposal.currency,
      position: 1,
    });

    // Update proposal + job statuses
    await context.supabase.from("proposals").update({ status: "accepted" }).eq("id", proposal.id);
    await context.supabase.from("proposals").update({ status: "declined" }).eq("job_id", job.id).neq("id", proposal.id);
    await context.supabase.from("jobs").update({ status: "in_progress" }).eq("id", job.id);
    return { contract_id: contract.id };
  });

// Proposals received across all of the current user's jobs (client view)
export const myReceivedProposals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: jobs, error: jErr } = await context.supabase
      .from("jobs")
      .select("id, title, status, currency, budget_min, budget_max, budget_type, proposal_count, created_at")
      .eq("client_id", context.userId)
      .order("created_at", { ascending: false });
    if (jErr) throw new Error(jErr.message);
    const jobIds = (jobs ?? []).map((j) => j.id);
    if (!jobIds.length) return [];
    const { data: proposals, error: pErr } = await context.supabase
      .from("proposals")
      .select("id, job_id, freelancer_id, cover_letter, bid_amount, currency, delivery_days, status, created_at")
      .in("job_id", jobIds)
      .order("created_at", { ascending: false });
    if (pErr) throw new Error(pErr.message);
    const fIds = [...new Set((proposals ?? []).map((p) => p.freelancer_id))];
    const [{ data: profiles }, { data: fp }] = await Promise.all([
      fIds.length
        ? context.supabase.from("profiles").select("id, display_name, avatar_url, verification, trust_score, id_verified, country").in("id", fIds)
        : Promise.resolve({ data: [] as any[] }),
      fIds.length
        ? context.supabase.from("freelancer_profiles").select("user_id, rating_avg, rating_count, completed_contracts, skills").in("user_id", fIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const pById = new Map((profiles ?? []).map((p: any) => [p.id, p]));
    const fById = new Map((fp ?? []).map((f: any) => [f.user_id, f]));
    return (jobs ?? []).map((job) => ({
      ...job,
      proposals: (proposals ?? [])
        .filter((p) => p.job_id === job.id)
        .map((p) => ({
          ...p,
          freelancer: pById.get(p.freelancer_id) ?? null,
          stats: fById.get(p.freelancer_id) ?? null,
        })),
    }));
  });
