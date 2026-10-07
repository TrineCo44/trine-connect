import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { smileBase, smileSignature } from "./verification.server";

const COUNTRY_DOCS: Record<string, string> = { EG: "NATIONAL_ID", KE: "NATIONAL_ID", NG: "NATIONAL_ID", SS: "PASSPORT", SD: "PASSPORT" };

export const startVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ countryCode: z.enum(["EG", "KE", "NG", "SS", "SD"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const partnerId = process.env["SMILE_ID_PARTNER_ID"];
    if (!partnerId || !process.env["SMILE_ID_API_KEY"]) {
      return { ok: false as const, reason: "not_configured" as const };
    }
    const { data: prof } = await context.supabase
      .from("profiles").select("id_verified").eq("id", context.userId).single();
    if (prof?.id_verified) return { ok: false as const, reason: "already_verified" as const };

    const origin = new URL(getRequest().url).origin;
    const timestamp = new Date().toISOString();
    const res = await fetch(`${smileBase()}/v1/smile_links`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        partner_id: partnerId,
        signature: smileSignature(timestamp),
        timestamp,
        name: "Trine ID verification",
        company_name: "Trine",
        id_types: [{ country: data.countryCode, id_type: COUNTRY_DOCS[data.countryCode], verification_method: "doc_verification" }],
        callback_url: `${origin}/api/public/kyc-webhook`,
        redirect_url: `${origin}/profile?verification=submitted`,
        data_privacy_policy_url: `${origin}/privacy`,
        is_single_use: true,
        user_id: context.userId,
        partner_params: { user_id: context.userId },
        expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
    });
    if (!res.ok) {
      console.error("Smile ID session error", res.status, await res.text());
      return { ok: false as const, reason: "provider_error" as const };
    }
    const json = (await res.json()) as { link?: string };
    if (!json.link) return { ok: false as const, reason: "provider_error" as const };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({ verification: "pending" }).eq("id", context.userId);
    return { ok: true as const, url: json.link };
  });
