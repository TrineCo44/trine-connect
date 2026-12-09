import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

// ============ PUBLIC FREELANCER PROFILE ============
export const getFreelancerPublicProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await admin();
    const [
      { data: profile, error: profileError },
      { data: freelancer, error: freelancerError },
      { data: portfolio, error: portfolioError },
      { data: reviews, error: reviewsError },
    ] = await Promise.all([
      sb.from("profiles")
        .select("id, display_name, avatar_url, cover_url, headline, country, verification, trust_score, id_verified, rating_avg, rating_count, created_at, account_frozen, account_hidden")
        .eq("id", data.id).maybeSingle(),
      sb.from("freelancer_profiles")
        .select("user_id, bio, skills, hourly_rate, hourly_rate_currency, portfolio_urls, years_experience, languages, rating_avg, rating_count, completed_contracts, created_at")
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

    for (const error of [profileError, freelancerError, portfolioError, reviewsError]) {
      if (error) throw new Error(error.message);
    }
    if (!profile || profile.account_frozen || (profile.account_hidden && context.userId !== data.id)) return null;
    if (context.userId !== data.id) {
      const viewedOn = new Date().toISOString().slice(0, 10);
      const { error: viewError } = await sb.from("freelancer_profile_views").upsert({
        freelancer_id: data.id,
        viewer_id: context.userId,
        viewed_on: viewedOn,
      }, { onConflict: "freelancer_id,viewer_id,viewed_on", ignoreDuplicates: true });
      // Analytics must never make a public profile unavailable if its optional migration is pending.
      if (viewError) console.warn("Could not record freelancer profile view:", viewError.message);
    }

    const publicProfile = { ...profile };
    delete publicProfile.account_frozen;
    delete publicProfile.account_hidden;

    const reviewerIds = [...new Set((reviews ?? []).map((r: any) => r.reviewer_id))];
    const contractIds = [...new Set((reviews ?? []).map((r: any) => r.contract_id))];
    const [{ data: reviewers }, { data: contracts }] = await Promise.all([
      reviewerIds.length
        ? sb.from("profiles").select("id, display_name, avatar_url").in("id", reviewerIds)
        : Promise.resolve({ data: [] as { id: string; display_name: string; avatar_url: string | null }[] }),
      contractIds.length
        ? sb.from("contracts").select("id, job_id").in("id", contractIds)
        : Promise.resolve({ data: [] as { id: string; job_id: string }[] }),
    ]);
    const jobIds = [...new Set((contracts ?? []).map((c: any) => c.job_id))];
    const { data: jobs } = jobIds.length
      ? await sb.from("jobs").select("id, title").in("id", jobIds)
      : { data: [] as { id: string; title: string }[] };

    const reviewerById = new Map<string, any>((reviewers ?? []).map((p: any) => [p.id, p]));
    const contractById = new Map<string, any>((contracts ?? []).map((c: any) => [c.id, c]));
    const jobById = new Map<string, any>((jobs ?? []).map((j: any) => [j.id, j]));

    return {
      profile: publicProfile,
      freelancer,
      portfolio: portfolio ?? [],
      reviews: (reviews ?? []).map((r: any) => {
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

    const [{ data: released, error: releasedError }, { data: mine, error: mineError }] = await Promise.all([
      context.supabase.from("milestones").select("contract_id, status").in("contract_id", ids).eq("status", "released"),
      context.supabase.from("reviews").select("contract_id").in("contract_id", ids).eq("reviewer_id", context.userId),
    ]);
    if (releasedError) throw new Error(releasedError.message);
    if (mineError) throw new Error(mineError.message);
    const releasedSet = new Set((released ?? []).map((m) => m.contract_id));
    const reviewedSet = new Set((mine ?? []).map((r) => r.contract_id));

    const eligible = (contracts ?? []).filter(
      (c) => (c.status === "completed" || (c.status === "active" && releasedSet.has(c.id))) && !reviewedSet.has(c.id),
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
      .from("contracts").select("id, client_id, freelancer_id, status").eq("id", data.contract_id).maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!contract) throw new Error("Contract not found");
    const isClient = contract.client_id === context.userId;
    const isFreelancer = contract.freelancer_id === context.userId;
    if (!isClient && !isFreelancer) throw new Error("Only people on this contract can leave a review");
    const reviewee = isClient ? contract.freelancer_id : contract.client_id;
    if (contract.status !== "completed") {
      const { data: released, error: milestoneError } = await context.supabase
        .from("milestones").select("id").eq("contract_id", contract.id).eq("status", "released").limit(1);
      if (milestoneError) throw new Error(milestoneError.message);
      if (!released?.length) throw new Error("Reviews are available after a project is completed or a payment is released");
    }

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
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const sb = await admin();
    const [{ data: profile, error: profileError }, { data: jobs, count: jobsCount }, { count: completedCount }, { data: reviews, error: reviewsError }] = await Promise.all([
      sb.from("profiles")
        .select("id, display_name, avatar_url, cover_url, headline, country, verification, trust_score, id_verified, rating_avg, rating_count, company_name, company_website, company_size, company_description, created_at, account_frozen, account_hidden")
        .eq("id", data.id).maybeSingle(),
      sb.from("jobs")
        .select("id, title, category, status, currency, budget_min, budget_max, budget_type, created_at", { count: "exact" })
        .eq("client_id", data.id)
        .in("status", ["open", "in_progress", "completed"])
        .order("created_at", { ascending: false })
        .limit(20),
      sb.from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("client_id", data.id)
        .eq("status", "completed"),
      sb.from("reviews")
        .select("id, contract_id, reviewer_id, rating, comment, created_at")
        .eq("reviewee_id", data.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (profileError) throw new Error(profileError.message);
    if (reviewsError) throw new Error(reviewsError.message);
    if (!profile || profile.account_frozen || (profile.account_hidden && context.userId !== data.id)) return null;
    const { data: viewerResult } = await context.supabase.auth.getUser();
    const { data: viewerRoles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    const hasClientRole = (viewerRoles ?? []).some((role: any) => role.role === "client");
    const hasFreelancerRole = (viewerRoles ?? []).some((role: any) => role.role === "freelancer");
    const activeRole = viewerResult.user?.user_metadata?.active_role ?? (hasFreelancerRole && !hasClientRole ? "freelancer" : "client");
    const publicProfile = { ...profile };
    delete publicProfile.account_frozen;
    delete publicProfile.account_hidden;
    if (activeRole !== "client" || !hasClientRole) {
      publicProfile.company_name = null;
      publicProfile.company_website = null;
      publicProfile.company_size = null;
      publicProfile.company_description = null;
    }

    const reviewerIds = [...new Set((reviews ?? []).map((r: any) => r.reviewer_id))];
    const contractIds = [...new Set((reviews ?? []).map((r: any) => r.contract_id))];
    const [{ data: reviewers, error: reviewersError }, { data: contracts, error: contractsError }] = await Promise.all([
      reviewerIds.length
        ? sb.from("profiles").select("id, display_name, avatar_url").in("id", reviewerIds)
        : Promise.resolve({ data: [] as { id: string; display_name: string; avatar_url: string | null }[], error: null }),
      contractIds.length
        ? sb.from("contracts").select("id, job_id").in("id", contractIds)
        : Promise.resolve({ data: [] as { id: string; job_id: string }[], error: null }),
    ]);
    if (reviewersError) throw new Error(reviewersError.message);
    if (contractsError) throw new Error(contractsError.message);
    const jobIds = [...new Set((contracts ?? []).map((c: any) => c.job_id))];
    const { data: reviewJobs, error: reviewJobsError } = jobIds.length
      ? await sb.from("jobs").select("id, title").in("id", jobIds)
      : { data: [] as { id: string; title: string }[], error: null };
    if (reviewJobsError) throw new Error(reviewJobsError.message);
    const reviewerById = new Map<string, any>((reviewers ?? []).map((r: any) => [r.id, r]));
    const contractById = new Map<string, any>((contracts ?? []).map((c: any) => [c.id, c]));
    const jobById = new Map<string, any>((reviewJobs ?? []).map((j: any) => [j.id, j]));

    return {
      profile: publicProfile,
      jobs: jobs ?? [],
      stats: {
        jobsPosted: jobsCount ?? jobs?.length ?? 0,
        completed: completedCount ?? 0,
        ratingAverage: Number(profile.rating_avg ?? 0),
        ratingCount: Number(profile.rating_count ?? 0),
      },
      reviews: (reviews ?? []).map((r: any) => ({
        ...r,
        reviewer: reviewerById.get(r.reviewer_id) ?? null,
        job_title: jobById.get(contractById.get(r.contract_id)?.job_id ?? "")?.title ?? null,
      })),
    };
  });


// ============ FREELANCER ANALYTICS ============
export const getMyFreelancerAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sb = await admin();
    const { data: freelancerProfile, error: freelancerProfileError } = await sb.from("freelancer_profiles").select("user_id").eq("user_id", context.userId).maybeSingle();
    if (freelancerProfileError) throw new Error(freelancerProfileError.message);
    if (!freelancerProfile) throw new Error("A freelancer profile is required to view analytics.");
    const since = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const [{ count: allTimeViews, error: countError }, { data: views, error: viewsError }, { data: proposals, error: proposalsError }, { data: contracts, error: contractsError }] = await Promise.all([
      sb.from("freelancer_profile_views")
        .select("id", { count: "exact", head: true })
        .eq("freelancer_id", context.userId),
      sb.from("freelancer_profile_views")
        .select("viewer_id, viewed_on")
        .eq("freelancer_id", context.userId)
        .gte("viewed_on", since)
        .order("viewed_on", { ascending: true }),
      sb.from("proposals").select("id, status").eq("freelancer_id", context.userId),
      sb.from("contracts").select("id, status").eq("freelancer_id", context.userId),
    ]);
    for (const error of [countError, viewsError, proposalsError, contractsError]) {
      if (error) throw new Error(error.message);
    }
    const daily = new Map<string, number>();
    for (const view of views ?? []) daily.set(view.viewed_on, (daily.get(view.viewed_on) ?? 0) + 1);
    const dailyViews = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(Date.now() - (13 - index) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      return { date, views: daily.get(date) ?? 0 };
    });
    const received = proposals ?? [];
    const completed = (contracts ?? []).filter((contract: any) => contract.status === "completed").length;
    return {
      profileViewsAllTime: allTimeViews ?? 0,
      profileViewsLast30Days: (views ?? []).length,
      uniqueVisitorsLast30Days: new Set((views ?? []).map((view: any) => view.viewer_id)).size,
      proposalsReceived: received.length,
      proposalsAccepted: received.filter((proposal: any) => proposal.status === "accepted").length,
      completedContracts: completed,
      dailyViews,
    };
  });
