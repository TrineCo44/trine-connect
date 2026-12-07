import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { scanMessage, applyEnforcement } from "@/lib/message-scanner";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

function isSafeChatAttachmentPath(path: string, threadId: string) {
  const prefix = `${threadId}/`;
  if (!path.startsWith(prefix)) return false;
  const filename = path.slice(prefix.length);
  return filename.length > 0 && !filename.includes("/") && !filename.includes("\\") && !filename.includes("..");
}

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
    if (th.client_id !== context.userId && th.freelancer_id !== context.userId) {
      throw new Error("You are not a participant in this conversation");
    }
    const otherId = th.client_id === context.userId ? th.freelancer_id : th.client_id;
    const db = await admin();
    const { data: other } = await db
      .from("profiles")
      .select("id, display_name, avatar_url")
      .eq("id", otherId)
      .maybeSingle();
    let escrowProtected = !!th.contract_id;
    if (!escrowProtected && th.job_id) {
      const { data: contract, error: contractError } = await context.supabase
        .from("contracts")
        .select("id")
        .eq("job_id", th.job_id)
        .eq("client_id", th.client_id)
        .eq("freelancer_id", th.freelancer_id)
        .limit(1)
        .maybeSingle();
      if (contractError) throw new Error(contractError.message);
      escrowProtected = !!contract;
    }
    return { ...th, other: other ?? null, otherId, otherRole: th.freelancer_id === context.userId ? "client" as const : "freelancer" as const, escrowProtected };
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
    const db = await admin();
    const { data: profiles } = uniq.length
      ? await db.from("profiles").select("id, display_name, avatar_url").in("id", uniq)
      : { data: [] as any[] };
    const byId = new Map<string, any>((profiles ?? []).map((p: any) => [p.id, p]));
    return (data ?? []).map((t) => ({
      ...t,
      other: byId.get(t.client_id === context.userId ? t.freelancer_id : t.client_id) ?? null,
    }));
  });

export const getOrCreateThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    other_user_id: z.string().uuid(),
    job_id: z.string().uuid(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.other_user_id === context.userId) {
      throw new Error("You cannot start a conversation with yourself");
    }

    const { data: job, error: jobError } = await context.supabase
      .from("jobs")
      .select("id, client_id")
      .eq("id", data.job_id)
      .maybeSingle();
    if (jobError) throw new Error(jobError.message);
    if (!job) throw new Error("Job not found");
    if (job.client_id === context.userId) {
      throw new Error("You cannot message yourself about your own job");
    }
    if (data.other_user_id !== job.client_id) {
      throw new Error("You can only contact the client who posted this job");
    }

    // Messaging a client from a job is available to users with the freelancer role,
    // even before they submit a proposal.
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "freelancer")
      .maybeSingle();
    if (roleError) throw new Error(roleError.message);
    if (!role) throw new Error("A freelancer account is required to contact this client");

    const client_id = job.client_id;
    const freelancer_id = context.userId;
    const { data: existing, error: existingError } = await context.supabase
      .from("message_threads")
      .select("id")
      .eq("client_id", client_id)
      .eq("freelancer_id", freelancer_id)
      .eq("job_id", data.job_id)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing) return { id: existing.id };

    const { data: row, error } = await context.supabase.from("message_threads").insert({
      client_id,
      freelancer_id,
      job_id: data.job_id,
    }).select("id").single();
    if (error?.code === "23505") {
      // Another request may have created the unique job/client/freelancer thread first.
      const { data: racedThread, error: racedError } = await context.supabase
        .from("message_threads")
        .select("id")
        .eq("client_id", client_id)
        .eq("freelancer_id", freelancer_id)
        .eq("job_id", data.job_id)
        .maybeSingle();
      if (racedError) throw new Error(racedError.message);
      if (racedThread) return { id: racedThread.id };
    }
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const listMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ thread_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("messages")
      .select("*").eq("thread_id", data.thread_id).order("created_at", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    const list = (rows ?? []).reverse();
    // Sign normal attachments; never expose view-once file paths.
    const paths = list.filter((m) => m.attachment_url && !m.view_once && isSafeChatAttachmentPath(m.attachment_url, data.thread_id)).map((m) => m.attachment_url as string);
    const signed = new Map<string, string>();
    if (paths.length) {
      const { data: urls, error: signingError } = await context.supabase.storage.from("chat-attachments").createSignedUrls(paths, 300);
      if (signingError) throw new Error(signingError.message);
      urls?.forEach((u) => { if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl); });
    }
    return list.map((m) => ({
      id: m.id,
      thread_id: m.thread_id,
      sender_id: m.sender_id,
      body: m.body,
      created_at: m.created_at,
      attachment_type: m.attachment_type,
      attachment_name: m.attachment_name,
      view_once: m.view_once,
      viewed_at: m.viewed_at,
      has_attachment: !!m.attachment_url,
      attachment_signed_url: m.attachment_url && !m.view_once ? signed.get(m.attachment_url) ?? null : null,
    }));
  });

export const openViewOnce = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ message_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // RLS confirms caller is a thread participant.
    const { data: msg, error: messageError } = await context.supabase.from("messages")
      .select("id, thread_id, sender_id, attachment_url, view_once, viewed_at").eq("id", data.message_id).maybeSingle();
    if (messageError) throw new Error(messageError.message);
    if (!msg || !msg.view_once || !msg.attachment_url) throw new Error("Not available");
    if (!isSafeChatAttachmentPath(msg.attachment_url, msg.thread_id)) throw new Error("Not available");
    if (msg.sender_id === context.userId) throw new Error("You sent this view-once media");
    if (msg.viewed_at) throw new Error("Already opened");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: s, error } = await supabaseAdmin.storage.from("chat-attachments").createSignedUrl(msg.attachment_url, 30);
    if (error || !s) throw new Error("Could not open media");
    const { data: claimed, error: claimError } = await supabaseAdmin.from("messages")
      .update({ viewed_at: new Date().toISOString() })
      .eq("id", msg.id)
      .is("viewed_at", null)
      .select("id")
      .maybeSingle();
    if (claimError) throw new Error(claimError.message);
    if (!claimed) throw new Error("Already opened");
    return { url: s.signedUrl };
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    thread_id: z.string().uuid(),
    body: z.string().max(4000),
    attachment: z.object({
      path: z.string().min(1).max(500),
      type: z.string().max(100),
      name: z.string().max(255),
      size: z.number().int().nonnegative(),
      view_once: z.boolean(),
    }).optional(),
  }).refine((v) => v.body.trim().length > 0 || !!v.attachment, "Message is empty").parse(i))
  .handler(async ({ data, context }) => {
    // Anti-circumvention: contact/payment details are filtered until escrow exists.
    const { data: th, error: threadError } = await context.supabase
      .from("message_threads")
      .select("client_id, freelancer_id, job_id, contract_id")
      .eq("id", data.thread_id)
      .maybeSingle();
    if (threadError) throw new Error(threadError.message);
    if (!th) throw new Error("Conversation not found");

    let escrowProtected = !!th.contract_id;
    if (!escrowProtected && th.job_id) {
      const { data: contract, error: contractError } = await context.supabase
        .from("contracts")
        .select("id")
        .eq("job_id", th.job_id)
        .eq("client_id", th.client_id)
        .eq("freelancer_id", th.freelancer_id)
        .limit(1)
        .maybeSingle();
      if (contractError) throw new Error(contractError.message);
      escrowProtected = !!contract;
    }

    if (data.attachment && !isSafeChatAttachmentPath(data.attachment.path, data.thread_id)) throw new Error("Invalid attachment");
    if (data.attachment && !/^(image|video)\//.test(data.attachment.type)) throw new Error("Only photos and videos are allowed");

    let body = "";
    let warning: string | null = null;
    let reasons: string[] = [];
    if (data.body.trim()) {
      const scan = scanMessage(data.body);
      const enforcement = applyEnforcement(scan, escrowProtected ? "warn" : "redact", data.body);
      if (!enforcement.allowed) throw new Error(enforcement.warning ?? "Message blocked");
      body = enforcement.textToSend;
      warning = enforcement.warning ?? null;
      reasons = scan.reasons.map(String);
    }

    const { data: createdMessage, error } = await context.supabase.from("messages").insert({
      thread_id: data.thread_id,
      sender_id: context.userId,
      body,
      attachment_url: data.attachment?.path ?? null,
      attachment_type: data.attachment?.type ?? null,
      attachment_name: data.attachment?.name ?? null,
      attachment_size: data.attachment?.size ?? null,
      view_once: data.attachment?.view_once ?? false,
    }).select("id").single();
    if (error) throw new Error(error.message);
    if (reasons.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: flagError } = await (supabaseAdmin as any).from("flagged_messages").insert({
        message_id: createdMessage.id,
        thread_id: data.thread_id,
        sender_id: context.userId,
        reasons,
      });
      if (flagError) throw new Error(`Message sent, but moderation queueing failed: ${flagError.message}`);
    }
    const { error: threadUpdateError } = await context.supabase.from("message_threads")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", data.thread_id);
    if (threadUpdateError) throw new Error(threadUpdateError.message);
    return { ok: true, warning, reasons };
  });
