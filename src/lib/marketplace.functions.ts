import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { getFreelancerLevelIndex } from "@/lib/freelancer-levels";

const CURRENCIES = ["USD", "EGP", "AED", "SAR", "KES", "NGN"] as const;

function serverPublicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

// Account visibility and verified account deletion.
export const setAccountVisibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ hidden: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { error } = await db.from("profiles")
      .update({ account_hidden: data.hidden })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { hidden: data.hidden };
  });

export const verifyAndSignOutOtherSessions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ email: z.string().email(), token: z.string().min(6).max(8) }).parse(i))
  .handler(async ({ data, context }) => {
    const verifier = serverPublicClient();
    const { data: verified, error: verifyError } = await verifier.auth.verifyOtp({
      email: data.email, token: data.token, type: "email",
    });
    if (verifyError || verified.user?.id !== context.userId || verified.user.email?.toLowerCase() !== data.email.toLowerCase()) {
      throw new Error("The email verification code is invalid or expired.");
    }
    const { error } = await context.supabase.auth.signOut({ scope: "others" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ email: z.string().email(), token: z.string().min(6).max(8) }).parse(i))
  .handler(async ({ data, context }) => {
    const verifier = serverPublicClient();
    const { data: verified, error: verifyError } = await verifier.auth.verifyOtp({
      email: data.email, token: data.token, type: "email",
    });
    if (verifyError || verified.user?.id !== context.userId || verified.user.email?.toLowerCase() !== data.email.toLowerCase()) {
      throw new Error("The email verification code is invalid or expired.");
    }
    const db = await admin();
    const { data: wallets, error: walletError } = await db.from("wallets")
      .select("currency, available, in_escrow").eq("user_id", context.userId);
    if (walletError) throw new Error(walletError.message);
    const balances = (wallets ?? []).filter((w: any) => Number(w.available) > 0.009 || Number(w.in_escrow) > 0.009);
    if (balances.length) {
      throw new Error("Withdraw or resolve every wallet balance, including escrow funds, before deleting your account.");
    }

    const { data: withdrawals, error: withdrawalError } = await db.from("withdrawal_requests")
      .select("*").eq("user_id", context.userId);
    if (withdrawalError) throw new Error(withdrawalError.message);
    if ((withdrawals ?? []).some((item: any) => ["pending", "processing"].includes(item.status))) throw new Error("Your account cannot be deleted while a withdrawal is pending or processing.");

    const { data: topups, error: topupError } = await db.from("paymob_topups")
      .select("*").eq("user_id", context.userId);
    if (topupError) throw new Error(topupError.message);
    if ((topups ?? []).some((item: any) => item.status === "pending")) {
      throw new Error("Wait for every pending wallet top-up to finish before deleting your account.");
    }

    const { data: contracts, error: contractError } = await db.from("contracts")
      .select("*").or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`);
    if (contractError) throw new Error(contractError.message);
    if ((contracts ?? []).some((item: any) => ["active", "disputed"].includes(item.status))) {
      throw new Error("Complete or resolve all active and disputed projects before deleting your account.");
    }

    const contractIds = (contracts ?? []).map((item: any) => item.id);
    const { data: milestones, error: milestoneError } = contractIds.length
      ? await db.from("milestones").select("*").in("contract_id", contractIds)
      : { data: [], error: null };
    if (milestoneError) throw new Error(milestoneError.message);
    const { data: transactions, error: transactionError } = await db.from("transactions")
      .select("*").eq("user_id", context.userId);
    if (transactionError) throw new Error(transactionError.message);

    const { data: invoices, error: invoiceError } = await db.from("invoices")
      .select("*").or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`);
    if (invoiceError) throw new Error(invoiceError.message);
    const { data: paymentJobs, error: paymentJobsError } = await db.from("payment_jobs")
      .select("*").or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`);
    if (paymentJobsError) throw new Error(paymentJobsError.message);
    const paymentJobIds = (paymentJobs ?? []).map((item: any) => item.id);
    const { data: paymentMilestones, error: paymentMilestoneError } = paymentJobIds.length
      ? await db.from("payment_milestones").select("*").in("job_id", paymentJobIds)
      : { data: [], error: null };
    if (paymentMilestoneError) throw new Error(paymentMilestoneError.message);
    if ((paymentMilestones ?? []).some((item: any) => item.stage !== "released" || item.dispute_flag)) {
      throw new Error("Complete or resolve all legacy payment-tracker milestones before deleting your account.");
    }
    const paymentMilestoneIds = (paymentMilestones ?? []).map((item: any) => item.id);
    const { data: paymentTransactions, error: paymentTransactionError } = paymentMilestoneIds.length
      ? await db.from("payment_transactions").select("*").in("milestone_id", paymentMilestoneIds)
      : { data: [], error: null };
    if (paymentTransactionError) throw new Error(paymentTransactionError.message);

    // Preserve the financial/audit trail before Auth cascades remove user-owned rows.
    const { error: archiveError } = await db.from("account_deletion_archive").upsert({
      original_user_id: context.userId,
      wallets: wallets ?? [],
      transactions: transactions ?? [],
      withdrawals: withdrawals ?? [],
      paymob_topups: topups ?? [],
      contracts: contracts ?? [],
      milestones: milestones ?? [],
      invoices: invoices ?? [],
      payment_jobs: paymentJobs ?? [],
      payment_milestones: paymentMilestones ?? [],
      payment_transactions: paymentTransactions ?? [],
      archived_at: new Date().toISOString(),
    }, { onConflict: "original_user_id" });
    if (archiveError) throw new Error(archiveError.message);

    const { error: revokeError } = await context.supabase.auth.signOut({ scope: "global" });
    if (revokeError) throw new Error(revokeError.message);
    const { error: deleteError } = await db.auth.admin.deleteUser(context.userId);
    if (deleteError) throw new Error(deleteError.message);
    return { ok: true };
  });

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
      .select("id, title, description, category, skills_required, budget_type, budget_min, budget_max, currency, deadline, status, proposal_count, created_at, client_id, company_name, company_website, company_size, company_description")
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
    const db = await admin();
    const attachments = await Promise.all(((job as any).attachments ?? []).filter((file: any) => typeof file.path === "string" && file.path.startsWith(`job-attachments/${job.client_id}/`)).map(async (file: any) => {
      const { data: signed } = await db.storage.from("deliverables").createSignedUrl(file.path, 60 * 60);
      return signed?.signedUrl ? { ...file, url: signed.signedUrl } : null;
    }));
    return { ...job, attachments: attachments.filter(Boolean), client };
  });

export const listFreelancers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ q: z.string().optional() }).parse(i ?? {}))
  .handler(async ({ data, context }) => {
    const sb = await admin();
    const { data: rows, error } = await sb
      .from("freelancer_profiles")
      .select("user_id, bio, skills, hourly_rate, hourly_rate_currency, rating_avg, rating_count, completed_contracts, created_at")
      .order("rating_avg", { ascending: false })
      .limit(60);
    if (error) throw new Error(error.message);
    const ids = (rows ?? []).map((r: any) => r.user_id);
    const { data: profiles } = ids.length
      ? await sb.from("profiles").select("id, display_name, avatar_url, headline, country, verification, id_verified, trust_score, account_frozen, account_hidden").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map<string, any>((profiles ?? []).map((p: any) => [p.id, p]));
    let out = (rows ?? [])
      .filter((f: any) => byId.get(f.user_id)?.account_frozen !== true && byId.get(f.user_id)?.account_hidden !== true)
      .map((f: any) => {
        const p: any = byId.get(f.user_id);
        return {
          ...f,
          profile: p ? {
            id: p.id,
            display_name: p.display_name,
            avatar_url: p.avatar_url,
            headline: p.headline,
            country: p.country,
            verification: p.verification,
          } : null,
        };
      });
    if (data.q) {
      const q = data.q.toLowerCase();
      out = out.filter((f: any) =>
        f.skills?.some((s: string) => s.toLowerCase().includes(q)) ||
        f.profile?.display_name?.toLowerCase().includes(q) ||
        f.profile?.headline?.toLowerCase().includes(q),
      );
    }
    const levelFor = (f: any) => getFreelancerLevelIndex({
      completedContracts: Number(f.completed_contracts ?? 0),
      ratingAverage: Number(f.rating_avg ?? 0),
      reviewCount: Number(f.rating_count ?? 0),
      trustScore: Number(byId.get(f.user_id)?.trust_score ?? 0),
      idVerified: !!byId.get(f.user_id)?.id_verified,
    });
    return out.map((f: any) => ({ ...f, freelancer_level: levelFor(f), new_seller_active: !!f.created_at && Date.now() - new Date(f.created_at).getTime() < 30 * 24 * 60 * 60 * 1000 })).sort((a: any, b: any) =>
      b.freelancer_level - a.freelancer_level ||
      Number(b.rating_avg ?? 0) - Number(a.rating_avg ?? 0) ||
      Number(b.completed_contracts ?? 0) - Number(a.completed_contracts ?? 0)
    );
  });

// Public aggregate counts only; no private job, contract, or payment details are exposed.
export const getPublicMarketplaceStats = createServerFn({ method: "GET" })
  .handler(async () => {
    const db = await admin();
    const [
      { count: openJobs, error: jobsError },
      { count: activeProjects, error: activeError },
      { count: completedProjects, error: completedError },
    ] = await Promise.all([
      db.from("jobs").select("id", { count: "exact", head: true }).eq("status", "open"),
      db.from("contracts").select("id", { count: "exact", head: true }).eq("status", "active"),
      db.from("contracts").select("id", { count: "exact", head: true }).eq("status", "completed"),
    ]);
    if (jobsError) throw new Error(jobsError.message);
    if (activeError) throw new Error(activeError.message);
    if (completedError) throw new Error(completedError.message);
    return {
      openJobs: openJobs ?? 0,
      activeProjects: activeProjects ?? 0,
      completedProjects: completedProjects ?? 0,
    };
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
    // Role writes are intentionally blocked for the authenticated database role.
    // Perform this narrowly-scoped self-assignment on the server after auth middleware
    // has verified the caller; never accept a user_id from the client.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { error } = await db
      .from("user_roles")
      .upsert({ user_id: context.userId, role: data.role }, { onConflict: "user_id,role" });
    if (error) throw new Error(error.message);
    if (data.role === "freelancer") {
      const { error: profileError } = await db
        .from("freelancer_profiles")
        .upsert({ user_id: context.userId }, { onConflict: "user_id" });
      if (profileError) throw new Error(profileError.message);
    }
    return { ok: true };
  });

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [
      { data: profile, error: profileError },
      { data: freelancer, error: freelancerError },
      { data: roles, error: rolesError },
    ] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id, display_name, avatar_url, cover_url, headline, gender, country, language, verification, id_verified, trust_score, rating_avg, rating_count, referral_code, company_name, company_website, company_size, company_description, account_hidden, created_at, updated_at")
        .eq("id", context.userId)
        .maybeSingle(),
      context.supabase.from("freelancer_profiles").select("*").eq("user_id", context.userId).maybeSingle(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    ]);
    if (profileError) throw new Error(`Could not load your profile: ${profileError.message}`);
    if (freelancerError) throw new Error(`Could not load your freelancer details: ${freelancerError.message}`);
    if (rolesError) throw new Error(`Could not load your account roles: ${rolesError.message}`);
    return { profile, freelancer, roles: roles?.map((r) => r.role) ?? [] };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    display_name: z.string().min(1).max(100),
    headline: z.string().max(200).optional().nullable(),
    gender: z.enum(["male", "female"]).optional().nullable(),
    cover_url: z.string().trim().url().max(1000).optional().nullable().or(z.literal("")),
    country: z.string().max(80).optional().nullable(),
    company_name: z.string().trim().max(120).optional().nullable(),
    company_website: z.string().trim().url().max(500).refine((value) => value.startsWith("https://") || value.startsWith("http://"), "Website must use http or https").optional().nullable().or(z.literal("")),
    company_size: z.string().max(40).optional().nullable(),
    company_description: z.string().max(1000).optional().nullable(),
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
    const [{ data: authResult }, { data: roleRows }] = await Promise.all([
      context.supabase.auth.getUser(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    ]);
    const canEditCompany = authResult.user?.user_metadata?.active_role === "client" &&
      (roleRows ?? []).some((role: any) => role.role === "client");
    const { error } = await context.supabase.from("profiles").update({
      display_name: data.display_name,
      headline: data.headline ?? null,
      gender: data.gender ?? null,
      cover_url: data.cover_url === undefined ? undefined : (data.cover_url || null),
      country: data.country ?? null,
      ...(canEditCompany ? {
        company_name: data.company_name ?? null,
        company_website: data.company_website === undefined ? undefined : (data.company_website || null),
        company_size: data.company_size ?? null,
        company_description: data.company_description ?? null,
      } : {}),
      language: data.language ?? undefined,
    }).eq("id", context.userId);
    if (error) throw new Error(error.message);
    const { data: hasF } = await context.supabase.from("freelancer_profiles").select("user_id").eq("user_id", context.userId).maybeSingle();
    if (hasF) {
      const { error: fErr } = await context.supabase.from("freelancer_profiles").update({
        bio: data.bio ?? null,
        skills: data.skills ?? [],
        hourly_rate: data.hourly_rate ?? null,
        hourly_rate_currency: data.hourly_rate_currency ?? "USD",
        portfolio_urls: data.portfolio_urls ?? [],
        years_experience: data.years_experience ?? null,
        languages: data.languages ?? [],
      }).eq("user_id", context.userId);
      if (fErr) throw new Error(fErr.message);
    }
    return { ok: true };
  });

// ============ JOBS ============
export const getJobAttachmentUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ name: z.string().min(1).max(200), content_type: z.enum(["image/png", "image/jpeg", "image/webp", "application/pdf"]), size: z.number().int().positive().max(10 * 1024 * 1024) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "client" });
    if (roleError) throw new Error(roleError.message);
    if (!allowed) throw new Error("Switch to Client mode before attaching job files.");
    const safe = data.name.replace(/[^\w.-]+/g, "_").replace(/\.\.+/g, ".").slice(-100);
    const path = `job-attachments/${context.userId}/${crypto.randomUUID()}-${safe}`;
    const db = await admin();
    const { data: signed, error } = await db.storage.from("deliverables").createSignedUploadUrl(path);
    if (error) throw new Error(error.message);
    return { path, token: signed.token as string };
  });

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
    company_name: z.string().trim().max(120).optional().nullable(),
    company_website: z.string().trim().url().max(500).optional().nullable().or(z.literal("")),
    company_size: z.string().trim().max(40).optional().nullable(),
    company_description: z.string().trim().max(1000).optional().nullable(),
    attachments: z.array(z.object({ path: z.string().min(1).max(500), name: z.string().max(200), size: z.number().int().positive().max(10 * 1024 * 1024), content_type: z.enum(["image/png", "image/jpeg", "image/webp", "application/pdf"]) })).max(10).default([]),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: hasClientRole, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "client",
    });
    if (roleError) throw new Error(roleError.message);
    if (!hasClientRole) throw new Error("Switch to Client mode before posting a job.");

    if (data.attachments.some((file) => !file.path.startsWith(`job-attachments/${context.userId}/`))) throw new Error("Invalid job attachment.");
    const { data: row, error } = await (context.supabase as any).from("jobs").insert({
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
      company_name: data.company_name?.trim() || null,
      company_website: data.company_website?.trim() || null,
      company_size: data.company_size?.trim() || null,
      company_description: data.company_description?.trim() || null,
      attachments: data.attachments,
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
    const { data: hasFreelancerRole, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "freelancer",
    });
    if (roleError) throw new Error(roleError.message);
    if (!hasFreelancerRole) throw new Error("Switch to Freelancer mode before submitting a proposal.");
    const { error: profileError } = await context.supabase.from("freelancer_profiles").upsert({ user_id: context.userId }, { onConflict: "user_id" });
    if (profileError) throw new Error(profileError.message);
    const { data: job, error: jobError } = await context.supabase.from("jobs")
      .select("client_id, status, currency").eq("id", data.job_id).maybeSingle();
    if (jobError) throw new Error(jobError.message);
    if (!job) throw new Error("Job not found");
    if (job.client_id === context.userId) throw new Error("You cannot apply to your own job");
    if (job.status !== "open") throw new Error("This job is no longer accepting proposals");
    if (job.currency !== data.currency) throw new Error("Proposal currency must match the job currency");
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
    const db = await admin();
    const { data: profiles } = ids.length
      ? await db.from("profiles").select("id, display_name, avatar_url, verification, trust_score, id_verified").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map<string, any>((profiles ?? []).map((p: any) => [p.id, p]));
    return (rows ?? []).map((p: any) => ({ ...p, freelancer: byId.get(p.freelancer_id) ?? null }));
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
    const { data: contractId, error } = await (context.supabase as any).rpc("accept_proposal", {
      _proposal_id: data.proposal_id,
    });
    if (error) throw new Error(error.message);
    if (typeof contractId !== "string") throw new Error("Could not create the contract");
    return { contract_id: contractId };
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
    const db = await admin();
    const [{ data: profiles }, { data: fp }] = await Promise.all([
      fIds.length
        ? db.from("profiles").select("id, display_name, avatar_url, verification, trust_score, id_verified, country").in("id", fIds)
        : Promise.resolve({ data: [] as any[] }),
      fIds.length
        ? db.from("freelancer_profiles").select("user_id, rating_avg, rating_count, completed_contracts, skills").in("user_id", fIds)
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


// ============ JOB-TO-FREELANCER MATCHING ============
export const getJobFreelancerMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ jobId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: job, error: jobError } = await context.supabase
      .from("jobs")
      .select("id, client_id, title, description, category, skills_required")
      .eq("id", data.jobId)
      .maybeSingle();
    if (jobError) throw new Error(jobError.message);
    if (!job || job.client_id !== context.userId) throw new Error("Only the job owner can view freelancer matches.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: freelancers, error: freelancerError } = await db
      .from("freelancer_profiles")
      .select("user_id, bio, skills, rating_avg, rating_count, completed_contracts")
      .limit(100);
    if (freelancerError) throw new Error(freelancerError.message);
    const ids = (freelancers ?? []).map((freelancer: any) => freelancer.user_id);
    if (!ids.length) return [];

    const { data: profiles, error: profilesError } = await db
      .from("profiles")
      .select("id, display_name, avatar_url, headline, verification, id_verified, trust_score, account_hidden, account_frozen")
      .in("id", ids);
    if (profilesError) throw new Error(profilesError.message);
    const profileById = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));

    const normalize = (value: string) => value.toLocaleLowerCase().replace(/[^\\p{L}\\p{N}+#. ]/gu, " ").replace(/\s+/g, " ").trim();
    const requiredSkills = [...new Set((job.skills_required ?? []).map((skill: string) => normalize(skill)).filter(Boolean))];
    const jobText = normalize([job.title, job.category, job.description].filter(Boolean).join(" "));
    const jobTerms = [...new Set(jobText.split(" ").filter((word: string) => word.length >= 4))].slice(0, 40);

    return (freelancers ?? []).flatMap((freelancer: any) => {
      const profile: any = profileById.get(freelancer.user_id);
      if (!profile || profile.account_hidden || profile.account_frozen || freelancer.user_id === context.userId) return [];
      const skills = (freelancer.skills ?? []).map((skill: string) => normalize(skill)).filter(Boolean);
      const matchedSkills = requiredSkills.filter((required: string) => skills.some((skill: string) => skill === required || skill.includes(required) || required.includes(skill)));
      const skillRatio = requiredSkills.length ? matchedSkills.length / requiredSkills.length : 0;
      const searchable = normalize([profile.headline, freelancer.bio, ...skills].filter(Boolean).join(" "));
      const keywordMatches = jobTerms.filter((term: string) => searchable.includes(term)).length;
      const keywordRatio = jobTerms.length ? keywordMatches / jobTerms.length : 0;
      const relevance = requiredSkills.length ? skillRatio * 70 : keywordRatio * 65;
      const extraContext = requiredSkills.length ? Math.min(keywordRatio * 10, 10) : 0;
      const rating = Math.min(Number(freelancer.rating_avg ?? 0) / 5, 1) * 8;
      const experience = Math.min(Number(freelancer.completed_contracts ?? 0) / 10, 1) * 5;
      const verified = profile.id_verified ? 7 : 0;
      const matchScore = Math.min(100, Math.round(relevance + extraContext + rating + experience + verified));
      if (matchScore < 15 || (requiredSkills.length ? matchedSkills.length === 0 : keywordMatches === 0)) return [];
      return [{
        freelancer_id: freelancer.user_id,
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
        headline: profile.headline,
        verification: profile.verification,
        id_verified: !!profile.id_verified,
        rating_avg: Number(freelancer.rating_avg ?? 0),
        rating_count: Number(freelancer.rating_count ?? 0),
        completed_contracts: Number(freelancer.completed_contracts ?? 0),
        skills,
        matched_skills: matchedSkills,
        match_score: matchScore,
      }];
    }).sort((a: any, b: any) => b.match_score - a.match_score || b.rating_avg - a.rating_avg).slice(0, 6);
  });
