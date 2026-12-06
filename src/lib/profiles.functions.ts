import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function serverPublicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

// ============ PUBLIC FREELANCER PROFILE ============
export const getFreelancerPublicProfile = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const sb = serverPublicClient();
    const [{ data: profile }, { data: freelancer }, { data: portfolio }, { data: reviews }] = await Promise.all([
      sb.from("profiles")
        .select("id, display_name, avatar_url, headline, country, verification, trust_score, id_verified, created_at")
        .eq("id", data.id).maybeSingle(),
      sb.from("freelancer_profiles")
        .select("user_id, bio, skills, hourly_rate, hourly_rate_currency, portfolio_urls, years_experience, languages, rating_avg, rating_count, completed_contracts")
        .eq("user_id", data.id).maybeSingle(),
      sb.from("portfolio_items")
        .select("id, title, description, image_url, position, created_at")
        .eq("freelancer_id", data.id)
        .order("position", { ascending: true }),
      sb.from("reviews")
        .select("id, contract_id, reviewer_id, rating, comment, created_at")
        .eq("reviewee_id", data.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (!profile) return null;

    const reviewerIds = [...new Set((reviews ?? []).map((r) => r.reviewer_id))];
    const contractIds = [...new Set((reviews ?? []).map((r) => r.contract_id))];
    const [{ data: reviewers }, { data: contracts }] = await Promise.all([
      reviewerIds.length
        ? sb.from("profiles").select("id, display_name, avatar_url").in("id", reviewerIds)
        : Promise.resolve({ data: [] as { id: string; display_name: string; avatar_url: string | null }[] }),
      contractIds.length
        ? sb.from("contracts").select("id, job_id").in("id", contractIds)
        : Promise.resolve({ data: [] as { id: string; job_id: string }[] }),
    ]);
    const jobIds = [...new Set((contracts ?? []).map((c) => c.job_id))];
    const { data: jobs } = jobIds.length
      ? await sb.from("jobs").select("id, title").in("id", jobIds)
      : { data: [] as { id: string; title: string }[] };

    const reviewerById = new Map((reviewers ?? []).map((p) => [p.id, p]));
    const contractById = new Map((contracts ?? []).map((c) => [c.id, c]));
    const jobById = new Map((jobs ?? []).map((j) => [j.id, j]));

    return {
      profile,
      freelancer,
      portfolio: portfolio ?? [],
      reviews: (reviews ?? []).map((r) => {
        const contract = contractById.get(r.contract_id);
        return {
          ...r,
          reviewer: reviewerById.get(r.reviewer_id) ?? null,
          job_title: contract ? (jobById.get(contract.job_id)?.title ?? null) : null,
        };
      }),
    };
  });

// ============ PORTFOLIO (owner) ============
export const myPortfolio = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("portfolio_items")
      .select("id, title, description, image_url, position, created_at")
      .eq("freelancer_id", context.userId)
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const addPortfolioItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(600).optional().nullable(),
    image_url: z.string().trim().url().max(500).optional().nullable().or(z.literal("")),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: last } = await context.supabase
      .from("portfolio_items").select("position")
      .eq("freelancer_id", context.userId)
      .order("position", { ascending: false }).limit(1).maybeSingle();
    const { error } = await context.supabase.from("portfolio_items").insert({
      freelancer_id: context.userId,
      title: data.title,
      description: data.description || null,
      image_url: data.image_url || null,
      position: (last?.position ?? 0) + 1,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePortfolioItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("portfolio_items").delete()
      .eq("id", data.id).eq("freelancer_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    avatar_url: z.string().trim().url().max(500).nullable().or(z.literal("")),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles").update({ avatar_url: data.avatar_url || null })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ REVIEWS ============
export const myPendingReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: contracts, error } = await context.supabase
      .from("contracts")
      .select("id, job_id, client_id, freelancer_id, currency, total_amount, status, created_at")
      .or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = (contracts ?? []).map((c) => c.id);
    if (!ids.length) return [];

    const [{ data: released }, { data: mine }] = await Promise.all([
      context.supabase.from("milestones").select("contract_id, status").in("contract_id", ids).eq("status", "released"),
      context.supabase.from("reviews").select("contract_id").in("contract_id", ids).eq("reviewer_id", context.userId),
    ]);
    const releasedSet = new Set((released ?? []).map((m) => m.contract_id));
    const reviewedSet = new Set((mine ?? []).map((r) => r.contract_id));

    const eligible = (contracts ?? []).filter(
      (c) => (releasedSet.has(c.id) || c.status === "completed") && !reviewedSet.has(c.id),
    );
    if (!eligible.length) return [];

    const jobIds = [...new Set(eligible.map((c) => c.job_id))];
    const other = (c: { client_id: string; freelancer_id: string }) => (c.client_id === context.userId ? c.freelancer_id : c.client_id);
    const fIds = [...new Set(eligible.map(other))];
    const [{ data: jobs }, { data: profiles }] = await Promise.all([
      context.supabase.from("jobs").select("id, title").in("id", jobIds),
      context.supabase.from("profiles").select("id, display_name, avatar_url").in("id", fIds),
    ]);
    const jobById = new Map((jobs ?? []).map((j) => [j.id, j]));
    const pById = new Map((profiles ?? []).map((p) => [p.id, p]));
    return eligible.map((c) => ({
      contract_id: c.id,
      job_title: jobById.get(c.job_id)?.title ?? "Project",
      freelancer: pById.get(other(c)) ?? null,
      freelancer_id: other(c),
      role: (c.client_id === context.userId ? "freelancer" : "client") as "freelancer" | "client",
      currency: c.currency,
      total_amount: c.total_amount,
    }));
  });

export const submitReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    contract_id: z.string().uuid(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional().nullable(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: contract, error: cErr } = await context.supabase
      .from("contracts").select("id, client_id, freelancer_id").eq("id", data.contract_id).maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!contract) throw new Error("Contract not found");
    const reviewee = contract.client_id === context.userId ? contract.freelancer_id : contract.client_id;

    const { error } = await context.supabase.from("reviews").insert({
      contract_id: data.contract_id,
      reviewer_id: context.userId,
      reviewee_id: reviewee,
      rating: data.rating,
      comment: data.comment || null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });


// ============ PUBLIC CLIENT PROFILE ============
export const getClientPublicProfile = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const sb = serverPublicClient();
    const [{ data: profile }, { data: jobs }] = await Promise.all([
      sb.from("profiles")
        .select("id, display_name, avatar_url, headline, country, verification, trust_score, id_verified, created_at")
        .eq("id", data.id).maybeSingle(),
      sb.from("jobs")
        .select("id, title, category, status, currency, budget_min, budget_max, budget_type, created_at")
        .eq("client_id", data.id)
        .in("status", ["open", "in_progress", "completed"])
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    if (!profile) return null;

    // Return aggregate reputation only; never expose another user's contract or review records.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: contracts }, { data: reviews }] = await Promise.all([
      supabaseAdmin.from("contracts").select("id, status").eq("client_id", data.id),
      supabaseAdmin.from("reviews").select("rating").eq("reviewee_id", data.id),
    ]);
    const completed = (contracts ?? []).filter((contract) => contract.status === "completed").length;
    const ratings = (reviews ?? []).map((review) => Number(review.rating)).filter((rating) => rating >= 1 && rating <= 5);
    const ratingAverage = ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : 0;

    return {
      profile,
      jobs: jobs ?? [],
      stats: {
        jobsPosted: jobs?.length ?? 0,
        contracts: contracts?.length ?? 0,
        completed,
        ratingAverage,
        ratingCount: ratings.length,
      },
    };
  });

// ============ PORTFOLIO (owner) ============
export const myPortfolio = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("portfolio_items")
      .select("id, title, description, image_url, position, created_at")
      .eq("freelancer_id", context.userId)
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const addPortfolioItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(600).optional().nullable(),
    image_url: z.string().trim().url().max(500).optional().nullable().or(z.literal("")),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: last } = await context.supabase
      .from("portfolio_items").select("position")
      .eq("freelancer_id", context.userId)
      .order("position", { ascending: false }).limit(1).maybeSingle();
    const { error } = await context.supabase.from("portfolio_items").insert({
      freelancer_id: context.userId,
      title: data.title,
      description: data.description || null,
      image_url: data.image_url || null,
      position: (last?.position ?? 0) + 1,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePortfolioItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("portfolio_items").delete()
      .eq("id", data.id).eq("freelancer_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    avatar_url: z.string().trim().url().max(500).nullable().or(z.literal("")),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles").update({ avatar_url: data.avatar_url || null })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ============ REVIEWS ============
export const myPendingReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: contracts, error } = await context.supabase
      .from("contracts")
      .select("id, job_id, client_id, freelancer_id, currency, total_amount, status, created_at")
      .or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = (contracts ?? []).map((c) => c.id);
    if (!ids.length) return [];

    const [{ data: released }, { data: mine }] = await Promise.all([
      context.supabase.from("milestones").select("contract_id, status").in("contract_id", ids).eq("status", "released"),
      context.supabase.from("reviews").select("contract_id").in("contract_id", ids).eq("reviewer_id", context.userId),
    ]);
    const releasedSet = new Set((released ?? []).map((m) => m.contract_id));
    const reviewedSet = new Set((mine ?? []).map((r) => r.contract_id));

    const eligible = (contracts ?? []).filter(
      (c) => (releasedSet.has(c.id) || c.status === "completed") && !reviewedSet.has(c.id),
    );
    if (!eligible.length) return [];

    const jobIds = [...new Set(eligible.map((c) => c.job_id))];
    const other = (c: { client_id: string; freelancer_id: string }) => (c.client_id === context.userId ? c.freelancer_id : c.client_id);
    const fIds = [...new Set(eligible.map(other))];
    const [{ data: jobs }, { data: profiles }] = await Promise.all([
      context.supabase.from("jobs").select("id, title").in("id", jobIds),
      context.supabase.from("profiles").select("id, display_name, avatar_url").in("id", fIds),
    ]);
    const jobById = new Map((jobs ?? []).map((j) => [j.id, j]));
    const pById = new Map((profiles ?? []).map((p) => [p.id, p]));
    return eligible.map((c) => ({
      contract_id: c.id,
      job_title: jobById.get(c.job_id)?.title ?? "Project",
      freelancer: pById.get(other(c)) ?? null,
      freelancer_id: other(c),
      role: (c.client_id === context.userId ? "freelancer" : "client") as "freelancer" | "client",
      currency: c.currency,
      total_amount: c.total_amount,
    }));
  });

export const submitReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    contract_id: z.string().uuid(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional().nullable(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: contract, error: cErr } = await context.supabase
      .from("contracts").select("id, client_id, freelancer_id").eq("id", data.contract_id).maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!contract) throw new Error("Contract not found");
    const reviewee = contract.client_id === context.userId ? contract.freelancer_id : contract.client_id;

    const { error } = await context.supabase.from("reviews").insert({
      contract_id: data.contract_id,
      reviewer_id: context.userId,
      reviewee_id: reviewee,
      rating: data.rating,
      comment: data.comment || null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });


// ============ PUBLIC CLIENT PROFILE ============
export const getClientPublicProfile = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const sb = serverPublicClient();
    const [{ data: profile }, { data: jobs }, { data: contracts }] = await Promise.all([
      sb.from("profiles")
        .select("id, display_name, avatar_url, headline, country, verification, trust_score, id_verified, created_at")
        .eq("id", data.id).maybeSingle(),
      sb.from("jobs")
        .select("id, title, category, status, currency, budget_min, budget_max, budget_type, created_at")
        .eq("client_id", data.id)
        .in("status", ["open", "in_progress", "completed"])
        .order("created_at", { ascending: false })
        .limit(20),
      sb.from("contracts")
        .select("id, status, created_at")
        .eq("client_id", data.id),
    ]);
    if (!profile) return null;
    const completed = (contracts ?? []).filter((contract) => contract.status === "completed").length;
    return {
      profile,
      jobs: jobs ?? [],
      stats: {
        jobsPosted: jobs?.length ?? 0,
        contracts: contracts?.length ?? 0,
        completed,
      },
    };
  });
