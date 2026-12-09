import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const requestSchema = z.object({
  mode: z.enum(["chat", "job", "proposal", "profile", "budget"]),
  message: z.string().trim().min(2).max(8_000),
  language: z.enum(["en", "ar", "fr"]).default("en"),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(4_000),
  })).max(10).default([]),
});

import { TRINE_PLATFORM_KNOWLEDGE } from "@/lib/trine-knowledge";

const MODE_GUIDANCE: Record<string, string> = {
  chat: "Answer questions about freelancing, client relationships, proposals, project delivery, and using TRINE. Be practical and clear.",
  job: "Turn the user's rough idea into a polished freelance job post. Include a clear title, overview, scope, deliverables, required skills, useful screening questions, and suggested milestones. Do not invent fixed budgets or deadlines.",
  proposal: "Help the freelancer write a tailored proposal using only facts and experience they provide. Never invent credentials, years of experience, portfolio work, results, or availability. If key facts are missing, use clear placeholders or ask for them.",
  profile: "Improve the user's freelancer profile or service description. Preserve their real skills and experience; never fabricate qualifications, clients, reviews, or results.",
  budget: "Help scope a project and provide a cautious budget and timeline range only when enough information is supplied. Explain assumptions and uncertainty; do not present estimates as guaranteed market rates.",
};

const instructions = (mode: string, language: string) => `
You are TRINE AI, the official platform assistant and helpful freelance marketplace assistant inside TRINE.
Your job is to help clients and freelancers work more clearly, fairly, and professionally.
Reply in the user's selected language: ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}.
Use natural, readable language and useful headings or bullets when appropriate.
Never claim to have accessed a user's TRINE account, profile, wallet, contracts, messages, or private data. You only know the text included in this request.
Never ask for passwords, one-time codes, payment card details, identity documents, or API keys.
Never make payments, publish jobs, submit proposals, change accounts, or perform actions on behalf of the user. You may prepare drafts for the user to review and submit themselves.
Do not invent facts about the user or TRINE policies. If information is missing, say so.
Use the verified platform knowledge below as your primary source for TRINE-specific questions. The published Privacy Policy (/privacy) and Terms of Service (/terms) remain authoritative. Do not contradict them or treat planned work as an existing feature.\n\n${TRINE_PLATFORM_KNOWLEDGE}\n\nCurrent assistant mode: ${mode}.
Mode guidance: ${MODE_GUIDANCE[mode]}
`.trim();

const CREDIT_COST: Record<z.infer<typeof requestSchema>["mode"], number> = {
  chat: 1,
  job: 2,
  proposal: 2,
  profile: 2,
  budget: 3,
};

const recentRequests = new Map<string, number[]>();
function enforceBestEffortRateLimit(userId: string) {
  const now = Date.now();
  const recent = (recentRequests.get(userId) ?? []).filter((time) => now - time < 10 * 60_000);
  if (recent.length >= 12) throw new Error("You've reached the short-term TRINE AI request limit. Please try again in a few minutes.");
  recent.push(now);
  recentRequests.set(userId, recent);
}

export const getTrineAiUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any).rpc("get_trine_ai_usage");
    if (error) {
      console.error("[TRINE AI] Could not load credit balance:", error.message);
      throw new Error("Could not load your TRINE AI credit balance.");
    }
    return data as {
      plan_key: string;
      plan_name: string;
      credits_limit: number;
      credits_used: number;
      credits_remaining: number;
      month_start: string;
    };
  });

export const askTrineAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => requestSchema.parse(input))
  .handler(async ({ data, context }) => {
    enforceBestEffortRateLimit(context.userId);

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("TRINE AI is not connected yet. An administrator needs to add the OPENAI_API_KEY secret in Lovable Cloud.");
    }

    const { data: config, error: configError } = await (context.supabase as any).rpc("get_trine_ai_runtime_config");
    if (configError || !config) throw new Error("TRINE AI settings are unavailable. Please contact support.");
    if (!config.enabled) throw new Error("TRINE AI is temporarily unavailable.");
    const cost = Number(config.mode_costs?.[data.mode] ?? CREDIT_COST[data.mode]);
    const { data: reservation, error: reserveError } = await (context.supabase as any)
      .rpc("consume_trine_ai_credits", { p_credits: cost });
    if (reserveError) {
      console.error("[TRINE AI] Credit reservation failed:", reserveError.message);
      throw new Error("TRINE AI couldn't check your credit balance. Please try again.");
    }
    if (!reservation?.ok) {
      throw new Error("You've used all your monthly TRINE AI credits. Upgrade your plan or wait until your credits renew.");
    }

    const refundCredits = async () => {
      // Refunds require the server-only service role so clients cannot mint credits via direct RPC.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await (supabaseAdmin as any).rpc("refund_trine_ai_credits_for_user", {
        p_user_id: context.userId,
        p_credits: cost,
      });
      if (error) console.error("[TRINE AI] Could not refund reserved credits:", error.message);
    };

    const history = data.history.slice(-10).map((item) => ({
      role: item.role,
      content: item.content.slice(0, 4_000),
    }));
    const input = [
      ...history,
      { role: "user", content: data.message },
    ];

    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: config.model || process.env.TRINE_AI_MODEL || "gpt-6-luna",
          instructions: [instructions(data.mode, data.language), config.global_instructions].filter(Boolean).join("\n\n"),
          input,
          max_output_tokens: Math.min(4000, Math.max(100, Number(config.max_output_tokens) || 1200)),
          store: false,
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      await refundCredits();
      console.error("[TRINE AI] Provider request failed:", error);
      throw new Error("TRINE AI couldn't connect right now. Your credits have been returned.");
    }

    if (!response.ok) {
      await refundCredits();
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      console.error("[TRINE AI] Provider request failed:", response.status, payload?.error?.message ?? "Unknown error");
      if (response.status === 401) throw new Error("TRINE AI connection failed. Please ask the administrator to check the API key. Your credits have been returned.");
      if (response.status === 429) throw new Error("TRINE AI is busy or its API usage limit has been reached. Your credits have been returned.");
      throw new Error("TRINE AI couldn't complete that request. Your credits have been returned.");
    }

    const payload = await response.json() as {
      output_text?: string;
      output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
    };
    const answer = payload.output_text?.trim()
      || payload.output?.flatMap((item) => item.content ?? []).find((part) => part.type === "output_text")?.text?.trim();

    if (!answer) {
      await refundCredits();
      throw new Error("TRINE AI returned an empty response. Your credits have been returned.");
    }

    const { data: usage } = await (context.supabase as any).rpc("get_trine_ai_usage");
    return { answer, usage };
  });
