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

const MODE_GUIDANCE: Record<string, string> = {
  chat: "Answer questions about freelancing, client relationships, proposals, project delivery, and using TRINE. Be practical and clear.",
  job: "Turn the user's rough idea into a polished freelance job post. Include a clear title, overview, scope, deliverables, required skills, useful screening questions, and suggested milestones. Do not invent fixed budgets or deadlines.",
  proposal: "Help the freelancer write a tailored proposal using only facts and experience they provide. Never invent credentials, years of experience, portfolio work, results, or availability. If key facts are missing, use clear placeholders or ask for them.",
  profile: "Improve the user's freelancer profile or service description. Preserve their real skills and experience; never fabricate qualifications, clients, reviews, or results.",
  budget: "Help scope a project and provide a cautious budget and timeline range only when enough information is supplied. Explain assumptions and uncertainty; do not present estimates as guaranteed market rates.",
};

const instructions = (mode: string, language: string) => `
You are TRINE AI, the helpful freelance marketplace assistant inside TRINE.
Your job is to help clients and freelancers work more clearly, fairly, and professionally.
Reply in the user's selected language: ${language === "ar" ? "Arabic" : language === "fr" ? "French" : "English"}.
Use natural, readable language and useful headings or bullets when appropriate.
Never claim to have accessed a user's TRINE account, profile, wallet, contracts, messages, or private data. You only know the text included in this request.
Never ask for passwords, one-time codes, payment card details, identity documents, or API keys.
Never make payments, publish jobs, submit proposals, change accounts, or perform actions on behalf of the user. You may prepare drafts for the user to review and submit themselves.
Do not invent facts about the user or TRINE policies. If information is missing, say so.
Current assistant mode: ${mode}.
Mode guidance: ${MODE_GUIDANCE[mode]}
`.trim();

const recentRequests = new Map<string, number[]>();
function enforceBestEffortRateLimit(userId: string) {
  const now = Date.now();
  const recent = (recentRequests.get(userId) ?? []).filter((time) => now - time < 10 * 60_000);
  if (recent.length >= 12) throw new Error("You've reached the TRINE AI limit for now. Please try again in a few minutes.");
  recent.push(now);
  recentRequests.set(userId, recent);
}

export const askTrineAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => requestSchema.parse(input))
  .handler(async ({ data, context }) => {
    enforceBestEffortRateLimit(context.userId);

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("TRINE AI is not connected yet. An administrator needs to add the OPENAI_API_KEY secret in Lovable Cloud.");
    }

    const history = data.history.slice(-10).map((item) => ({
      role: item.role,
      content: item.content.slice(0, 4_000),
    }));
    const input = [
      ...history,
      { role: "user", content: data.message },
    ];

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.TRINE_AI_MODEL || "gpt-6-luna",
        instructions: instructions(data.mode, data.language),
        input,
        max_output_tokens: 1_200,
        store: false,
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      console.error("[TRINE AI] Provider request failed:", response.status, payload?.error?.message ?? "Unknown error");
      if (response.status === 401) throw new Error("TRINE AI connection failed. Please ask the administrator to check the API key.");
      if (response.status === 429) throw new Error("TRINE AI is busy or its API usage limit has been reached. Please try again shortly.");
      throw new Error("TRINE AI couldn't complete that request. Please try again.");
    }

    const payload = await response.json() as {
      output_text?: string;
      output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
    };
    const answer = payload.output_text?.trim()
      || payload.output?.flatMap((item) => item.content ?? []).find((part) => part.type === "output_text")?.text?.trim();

    if (!answer) throw new Error("TRINE AI returned an empty response. Please try again.");
    return { answer };
  });
