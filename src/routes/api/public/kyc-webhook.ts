import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { APPROVED_CODES, REJECTED_CODES, verifySmileSignature } from "@/lib/verification.server";

const Payload = z.object({
  ResultCode: z.string().max(10),
  signature: z.string().max(200),
  timestamp: z.string().max(60),
  Country: z.string().max(5).optional(),
  PartnerParams: z.object({ user_id: z.string().uuid() }).passthrough(),
}).passthrough();

export const Route = createFileRoute("/api/public/kyc-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = Payload.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("Bad request", { status: 400 });
        const p = parsed.data;
        if (!verifySmileSignature(p.timestamp, p.signature)) {
          return new Response("Invalid signature", { status: 401 });
        }
        const userId = p.PartnerParams.user_id;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        if (APPROVED_CODES.has(p.ResultCode)) {
          const { data: prof } = await supabaseAdmin
            .from("profiles").select("id_verified").eq("id", userId).single();
          if (prof && !prof.id_verified) {
            await supabaseAdmin.from("profiles").update({
              id_verified: true,
              verification: "verified",
              ...(p.Country ? { country: p.Country } : {}),
            }).eq("id", userId);
            await supabaseAdmin.rpc("adjust_trust_score", { _user_id: userId, _delta: 10 });
            await supabaseAdmin.rpc("notify_user", {
              _user_id: userId, _kind: "system", _title: "ID verified",
              _body: "Your identity is verified. +10 trust score.", _link: "/profile",
            });
          }
        } else if (REJECTED_CODES.has(p.ResultCode)) {
          await supabaseAdmin.from("profiles").update({ verification: "rejected" }).eq("id", userId);
          await supabaseAdmin.rpc("notify_user", {
            _user_id: userId, _kind: "system", _title: "ID verification not approved",
            _body: "We couldn't verify your document. Please try again with a clear photo.", _link: "/profile",
          });
        }
        return new Response("ok");
      },
    },
  },
});
