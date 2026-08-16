// src/lib/referrals.ts
import { supabase } from "@/integrations/supabase/client";

export interface Referral {
  id: string;
  referrer_id: string;
  referral_code: string;
  referred_user_id: string | null;
  status: "pending" | "signed_up" | "rewarded";
  created_at: string;
}

// Generates a short, shareable referral code. Simple approach:
// first 6 chars of the user's id + a random suffix, uppercased.
function generateReferralCode(userId: string): string {
  const base = userId.replace(/-/g, "").slice(0, 6);
  const suffix = Math.random().toString(36).slice(2, 5);
  return (base + suffix).toUpperCase();
}

// Get (or create) the current user's referral code
export async function getOrCreateReferralCode(userId: string): Promise<string> {
  const { data: existing } = await supabase
    .from("referrals")
    .select("referral_code")
    .eq("referrer_id", userId)
    .is("referred_user_id", null)
    .limit(1)
    .maybeSingle();

  if (existing) return existing.referral_code;

  const code = generateReferralCode(userId);
  const { data, error } = await supabase
    .from("referrals")
    .insert({ referrer_id: userId, referral_code: code })
    .select("referral_code")
    .single();

  if (error) throw error;
  return data.referral_code;
}

// Call this at signup time when a new user enters a referral code
export async function applyReferralCode(code: string, newUserId: string): Promise<void> {
  const { error } = await supabase
    .from("referrals")
    .update({ referred_user_id: newUserId, status: "signed_up" })
    .eq("referral_code", code)
    .is("referred_user_id", null);

  if (error) throw error;
}

// Get a user's referral stats
export async function getReferralStats(userId: string): Promise<Referral[]> {
  const { data, error } = await supabase
    .from("referrals")
    .select("*")
    .eq("referrer_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data as Referral[];
}
