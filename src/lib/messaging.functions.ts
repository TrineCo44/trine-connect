import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { scanMessage, applyEnforcement } from "@/lib/message-scanner";

export const getThread = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ thread_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: th, error } = await context.supabase
      .from("message_threads")
      .select("id, client_id, freelancer_id, job_id, contract_id")
      .eq("id", data.thread_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!th) return null;
    const otherId = th.client_id === context.userId ? th.freelancer_id : th.client_id;
    const { data: other } = await context.supabase
      .from("profiles")
      .select("id, display_name, avatar_url")
      .eq("id", otherId)
      .maybeSingle();
    let escrowProtected = !!th.contract_id;
    if (!escrowProtected && th.job_id) {
      const { data: contract } = await context.supabase
        .from("contracts")
        .select("id")
        .eq("job_id", th.job_id)
        .eq("client_id", th.client_id)
        .eq("freelancer_id", th.freelancer_id)
        .limit(1)
        .maybeSingle();
      escrowProtected = !!contract;
    }
    return { ...th, other: other ?? null, otherId, escrowProtected };
  });


export const listMyThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("message_threads")
      .select("id, client_id, freelancer_id, last_message_at, job_id")
      .or(`client_id.eq.${context.userId},freelancer_id.eq.${context.userId}`)
      .order("last_message_at", { ascending: false });
    if (error) throw new Error(error.message);
    const otherIds = (data ?? []).map((t) => t.client_id === context.userId ? t.freelancer_id : t.client_id);
    const uniq = [...new Set(otherIds)];
    const { data: profiles } = uniq.length
      ? await context.supabase.from("profiles").select("id, display_name, avatar_url").in("id", uniq)
      : { data: [] as any[] };
    const byId = new Map(profiles?.map((p) => [p.id, p]) ?? []);
    return (data ?? []).map((t) => ({
      ...t,
      other: byId.get(t.client_id === context.userId ? t.freelancer_id : t.client_id) ?? null,
    }));
  });

export const getOrCreateThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ other_user_id: z.string().uuid(), job_id: z.string().uuid().optional() }).parse(i))
  .handler(async ({ data, context }) => {
    // Determine who is client and who is freelancer via job, else caller as client fallback.
    let client_id = context.userId;
    let freelancer_id = data.other_user_id;
    if (data.job_id) {
      const { data: job } = await context.supabase.from("jobs").select("client_id").eq("id", data.job_id).maybeSingle();
      if (job) {
        client_id = job.client_id;
        freelancer_id = job.client_id === context.userId ? data.other_user_id : context.userId;
      }
    }
    const { data: existing } = await context.supabase
      .from("message_threads")
      .select("id")
      .eq("client_id", client_id).eq("freelancer_id", freelancer_id)
      .eq("job_id", data.job_id ?? null as any)
      .maybeSingle();
    if (existing) return { id: existing.id };
    const { data: row, error } = await context.supabase.from("message_threads").insert({
      client_id, freelancer_id, job_id: data.job_id ?? null,
    }).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const listMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ thread_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("messages")
      .select("*").eq("thread_id", data.thread_id).order("created_at", { ascending: true }).limit(200);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ thread_id: z.string().uuid(), body: z.string().min(1).max(4000) }).parse(i))
  .handler(async ({ data, context }) => {
    // Anti-circumvention: contact/payment details are filtered until escrow exists.
    const { data: th } = await context.supabase
      .from("message_threads")
      .select("client_id, freelancer_id, job_id, contract_id")
      .eq("id", data.thread_id)
      .maybeSingle();

    let escrowProtected = !!th?.contract_id;
    if (!escrowProtected && th?.job_id) {
      const { data: contract } = await context.supabase
        .from("contracts")
        .select("id")
        .eq("job_id", th.job_id)
        .eq("client_id", th.client_id)
        .eq("freelancer_id", th.freelancer_id)
        .limit(1)
        .maybeSingle();
      escrowProtected = !!contract;
    }

    const scan = scanMessage(data.body);
    const enforcement = applyEnforcement(scan, escrowProtected ? "warn" : "redact", data.body);
    if (!enforcement.allowed) throw new Error(enforcement.warning ?? "Message blocked");

    const { error } = await context.supabase.from("messages").insert({
      thread_id: data.thread_id,
      sender_id: context.userId,
      body: enforcement.textToSend,
    });
    if (error) throw new Error(error.message);
    await context.supabase.from("message_threads").update({ last_message_at: new Date().toISOString() }).eq("id", data.thread_id);
    return { ok: true, warning: enforcement.warning, reasons: scan.reasons };
  });
