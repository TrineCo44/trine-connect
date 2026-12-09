import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const settingsSchema = z.object({
  enabled: z.boolean(),
  model: z.string().trim().min(1).max(100),
  global_instructions: z.string().max(4000),
  max_output_tokens: z.number().int().min(100).max(4000),
  mode_costs: z.object({
    chat: z.number().int().min(1).max(5),
    job: z.number().int().min(1).max(5),
    proposal: z.number().int().min(1).max(5),
    profile: z.number().int().min(1).max(5),
    budget: z.number().int().min(1).max(5),
  }),
});
const planSchema = z.array(z.object({
  plan_key: z.enum(["free","starter","pro","business"]),
  display_name: z.string().trim().min(1).max(40),
  monthly_price_cents: z.number().int().min(0).max(100000),
  monthly_credits: z.number().int().min(0).max(1000000),
  enabled: z.boolean(),
})).length(4);

export const getTrineAiAdminConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any).rpc("get_trine_ai_admin_config");
    if (error) throw new Error(error.message.includes("Forbidden") ? "Admin access required." : "Could not load TRINE AI settings.");
    return data as { settings: { enabled: boolean; model: string; global_instructions: string; max_output_tokens: number; mode_costs: Record<string, number> }; plans: Array<{ plan_key: string; display_name: string; monthly_price_cents: number; monthly_credits: number; enabled: boolean }> };
  });

export const updateTrineAiAdminConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ settings: settingsSchema, plans: planSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await (context.supabase as any).rpc("update_trine_ai_admin_config", {
      p_settings: data.settings,
      p_plans: data.plans,
    });
    if (error) throw new Error(error.message.includes("Forbidden") ? "Admin access required." : error.message || "Could not save TRINE AI settings.");
    return result;
  });
