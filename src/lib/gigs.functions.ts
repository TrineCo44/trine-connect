import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { getFreelancerLevelIndex } from "@/lib/freelancer-levels";

const packageSchema = z.object({
  price: z.number().min(5).max(100000),
  delivery_days: z.number().int().min(1).max(365),
  revisions: z.number().int().min(0).max(20).default(1),
  description: z.string().trim().min(5).max(500),
});

const gigSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(20).max(4000),
  category: z.string().trim().min(1).max(100),
  packages: z.object({
    basic: packageSchema,
    standard: packageSchema,
    premium: packageSchema,
  }),
  is_active: z.boolean(),
});

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

export const listActiveGigs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const db = await admin();
    const { data: gigs, error } = await db.from("freelancer_gigs")
      .select("id, freelancer_id, title, description, category, packages, is_active, created_at")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    const ids = [...new Set((gigs ?? []).map((gig: any) => gig.freelancer_id))];
    const [{ data: profiles, error: profilesError }, { data: stats, error: statsError }] = await Promise.all([
      ids.length
        ? db.from("profiles").select("id, display_name, avatar_url, headline, account_frozen, account_hidden, id_verified, trust_score").in("id", ids)
        : Promise.resolve({ data: [], error: null }),
      ids.length
        ? db.from("freelancer_profiles").select("user_id, completed_contracts, rating_avg, rating_count, created_at").in("user_id", ids)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (profilesError) throw new Error(profilesError.message);
    if (statsError) throw new Error(statsError.message);
    const byId = new Map<string, any>((profiles ?? []).map((profile: any) => [profile.id, profile]));
    const statsById = new Map<string, any>((stats ?? []).map((row: any) => [row.user_id, row]));
    const levelFor = (id: string) => {
      const s: any = statsById.get(id) ?? {};
      const p: any = byId.get(id) ?? {};
      return getFreelancerLevelIndex({
        completedContracts: Number(s.completed_contracts ?? 0),
        ratingAverage: Number(s.rating_avg ?? 0),
        reviewCount: Number(s.rating_count ?? 0),
        trustScore: Number(p.trust_score ?? 0),
        idVerified: !!p.id_verified,
      });
    };
    return (gigs ?? [])
      .filter((gig: any) => byId.get(gig.freelancer_id)?.account_frozen !== true && byId.get(gig.freelancer_id)?.account_hidden !== true)
      .map((gig: any) => {
        const profile: any = byId.get(gig.freelancer_id) ?? {};
        return {
          ...gig,
          freelancer: {
            id: profile.id,
            display_name: profile.display_name,
            avatar_url: profile.avatar_url,
            headline: profile.headline,
            level: levelFor(gig.freelancer_id),
            new_seller_active: levelFor(gig.freelancer_id) === 0 && !!statsById.get(gig.freelancer_id)?.created_at && Date.now() - new Date(statsById.get(gig.freelancer_id).created_at).getTime() < 30 * 24 * 60 * 60 * 1000,
          },
        };
      })
      .sort((a: any, b: any) =>
        (b.freelancer?.level ?? 0) - (a.freelancer?.level ?? 0) ||
        Number(statsById.get(b.freelancer_id)?.rating_avg ?? 0) - Number(statsById.get(a.freelancer_id)?.rating_avg ?? 0) ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  });

export const listFreelancerGigs = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ freelancer_id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: gigs, error } = await db.from("freelancer_gigs")
      .select("id, freelancer_id, title, description, category, packages, is_active, created_at")
      .eq("freelancer_id", data.freelancer_id)
      .eq("is_active", true)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("account_frozen, account_hidden").eq("id", data.freelancer_id).maybeSingle();
    if (profileError) throw new Error(profileError.message);
    return profile?.account_frozen || profile?.account_hidden ? [] : (gigs ?? []);
  });

export const listMyGigs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { data, error } = await db.from("freelancer_gigs")
      .select("id, freelancer_id, title, description, category, packages, is_active, created_at")
      .eq("freelancer_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const saveFreelancerGig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => gigSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { data: role, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "freelancer",
    });
    if (roleError) throw new Error(roleError.message);
    if (!role) throw new Error("Freelancer account required");

    const db = await admin();
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("account_frozen").eq("id", context.userId).maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (profile?.account_frozen) throw new Error("Your account is frozen and cannot publish or edit services");
    if (data.id) {
      const { data: existing, error } = await db.from("freelancer_gigs")
        .select("id, freelancer_id").eq("id", data.id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!existing || existing.freelancer_id !== context.userId) throw new Error("Gig not found");
    }
    const row = {
      freelancer_id: context.userId,
      title: data.title,
      description: data.description,
      category: data.category,
      packages: data.packages,
      is_active: data.is_active,
      updated_at: new Date().toISOString(),
    };
    const query = data.id
      ? db.from("freelancer_gigs").update(row).eq("id", data.id)
      : db.from("freelancer_gigs").insert(row);
    const { data: saved, error } = await query.select("id").single();
    if (error) throw new Error(error.message);
    return { id: saved.id };
  });


export const createPackageOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    gig_id: z.string().uuid(),
    tier: z.enum(["basic", "standard", "premium"]),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: hasClientRole, error: roleError } = await db.rpc("has_role", {
      _user_id: context.userId,
      _role: "client",
    });
    if (roleError) throw new Error(roleError.message);
    if (!hasClientRole) throw new Error("Switch to Client mode before buying a service.");
    const { data: result, error } = await db.rpc("create_gig_order", {
      _client_id: context.userId,
      _gig_id: data.gig_id,
      _tier: data.tier,
    });
    if (error) throw new Error(error.message);
    return result as { order_id: string; contract_id: string; milestone_id: string; amount: number; client_fee: number };
  });

export const getMyGigOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { data, error } = await db.from("gig_orders")
      .select("id, gig_id, client_id, freelancer_id, contract_id, tier, amount, currency, delivery_days, status, created_at")
      .or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });
