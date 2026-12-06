import { useUi } from "@/i18n/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, useRef } from "react";
import { listMessages, sendMessage, getThread, openViewOnce } from "@/lib/messaging.functions";
import { scanMessage } from "@/lib/message-scanner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useChatPresence } from "@/hooks/use-chat-presence";
import { ChatHeader } from "@/components/chat/chat-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useTranslation } from "@/i18n/use-translation";
import { Send, ShieldAlert, Paperclip, X, Eye, EyeOff, Loader2, Timer } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/messages/$threadId")({
  head: () => ({
    meta: [
      { title: "Conversation · Trine" },
      { name: "description", content: "Chat, share photos and videos safely inside Trine." },
      { property: "og:title", content: "Conversation · Trine" },
      { property: "og:description", content: "Secure messaging between clients and freelancers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Thread,
});

const MAX_SIZE = 50 * 1024 * 1024;

function Thread() {
  const ui = useUi();
  const { threadId } = Route.useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const fn = useServerFn(listMessages);
  const sendFn = useServerFn(sendMessage);
  const threadFn = useServerFn(getThread);
  const openOnceFn = useServerFn(openViewOnce);
  const { data: msgs } = useQuery({ queryKey: ["thread", threadId], queryFn: () => fn({ data: { thread_id: threadId } }) });
  const { data: thread } = useQuery({ queryKey: ["thread-meta", threadId], queryFn: () => threadFn({ data: { thread_id: threadId } }) });
  const [text, setText] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [viewOnce, setViewOnce] = useState(false);
  const [viewer, setViewer] = useState<{ url: string; type: string; once: boolean } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { theirStatus, broadcastTyping } = useChatPresence(threadId, user?.id, thread?.otherId);

  useEffect(() => {
    const channel = supabase
      .channel(`thread:${threadId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` }, () => {
        qc.invalidateQueries({ queryKey: ["thread", threadId] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [threadId, qc]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  useEffect(() => {
    if (!user?.id || !threadId) return;
    void supabase.from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("kind", "message")
      .eq("link", `/messages/${threadId}`)
      .is("read_at", null);
  }, [user?.id, threadId]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const escrowProtected = !!thread?.escrowProtected;
  const liveScan = text.trim() ? scanMessage(text) : null;
  const willFilter = !escrowProtected && !!liveScan?.flagged;

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (!/^(image|video)\//.test(f.type)) return toast.error(ui("Only photos and videos can be sent"));
    if (f.size > MAX_SIZE) return toast.error(ui("File is too large (max 50 MB)"));
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setViewOnce(false);
  };
  const clearFile = () => { setFile(null); setPreview(null); setViewOnce(false); if (fileRef.current) fileRef.current.value = ""; };

  const mut = useMutation({
    mutationFn: async () => {
      let attachment;
      if (file) {
        const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        const path = `${threadId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("chat-attachments").upload(path, file, { contentType: file.type });
        if (error) throw new Error(error.message);
        attachment = { path, type: file.type, name: file.name.slice(0, 255), size: file.size, view_once: viewOnce };
      }
      return sendFn({ data: { thread_id: threadId, body: text, attachment } });
    },
    onSuccess: (res) => {
      setText("");
      clearFile();
      setWarning((res as { warning?: string | null })?.warning ?? null);
      qc.invalidateQueries({ queryKey: ["thread", threadId] });
    },
    onError: (e: unknown) => setWarning(e instanceof Error ? e.message : null),
  });

  const openOnce = async (id: string, type: string) => {
    try {
      const { url } = await openOnceFn({ data: { message_id: id } });
      setViewer({ url, type, once: true });
      qc.invalidateQueries({ queryKey: ["thread", threadId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : ui("Could not open"));
    }
  };

  const canSend = (!!text.trim() || !!file) && !mut.isPending;

  return (
    <div className="mx-auto flex h-[calc(100dvh-8rem)] min-h-[28rem] max-w-4xl flex-col px-2 py-3 sm:px-6 sm:py-5">
      <Card className="flex flex-1 flex-col overflow-hidden rounded-[1.75rem] border-border/70 bg-card/95 p-0 shadow-elevated">
        <ChatHeader
          name={thread?.other?.display_name ?? "—"}
          avatarUrl={thread?.other?.avatar_url}
          status={theirStatus}
          escrowProtected={escrowProtected}
          profileId={thread?.otherId}
          profileRole={thread?.otherRole}
        />
        <div className="flex-1 space-y-3 overflow-y-auto bg-gradient-to-b from-background/60 to-card p-4 sm:p-6">
          {(msgs ?? []).map((m) => {
            const mine = m.sender_id === user?.id;
            const isVideo = m.attachment_type?.startsWith("video/");
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[75%] overflow-hidden rounded-2xl text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {m.has_attachment && m.view_once && (
                    <button
                      type="button"
                      disabled={mine || !!m.viewed_at}
                      onClick={() => openOnce(m.id, m.attachment_type ?? "image/")}
                      className="flex items-center gap-2 px-4 py-3 font-medium disabled:opacity-70"
                    >
                      {m.viewed_at ? <EyeOff className="h-4 w-4" /> : <Timer className="h-4 w-4" />}
                      {m.viewed_at
                        ? ui("Opened")
                        : mine
                          ? ui(isVideo ? "View once video sent" : "View once photo sent")
                          : ui(isVideo ? "Tap to view video once" : "Tap to view photo once")}
                    </button>
                  )}
                  {m.has_attachment && !m.view_once && m.attachment_signed_url && (
                    isVideo ? (
                      <video src={m.attachment_signed_url} controls playsInline preload="metadata" className="max-h-72 w-full bg-background" />
                    ) : (
                      <button type="button" onClick={() => setViewer({ url: m.attachment_signed_url!, type: m.attachment_type ?? "image/", once: false })}>
                        <img src={m.attachment_signed_url} alt={m.attachment_name ?? ui("Photo")} className="max-h-72 w-full object-cover" loading="lazy" />
                      </button>
                    )
                  )}
                  {m.body && <div className="px-4 py-2">{m.body}</div>}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {(warning || willFilter) && (
          <div className="flex items-start gap-2 border-t border-border bg-muted/60 px-4 py-2 text-xs text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <span>
              {warning ??
                ui("Contact details and off-platform payment info are hidden until a contract is funded. Keeping payments in Trine escrow is what protects you.")}
            </span>
          </div>
        )}

        {file && preview && (
          <div className="flex items-center gap-3 border-t border-border bg-muted/40 px-3 py-2">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-background">
              {file.type.startsWith("video/") ? (
                <video src={preview} className="h-full w-full object-cover" muted />
              ) : (
                <img src={preview} alt={ui("Selected")} className="h-full w-full object-cover" />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-xs text-muted-foreground">{file.name}</span>
              <div className="flex gap-1">
                <Button type="button" size="sm" variant={!viewOnce ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => setViewOnce(false)}>
                  <Eye className="me-1 h-3 w-3" />  {ui("Normal")} </Button>
                <Button type="button" size="sm" variant={viewOnce ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => setViewOnce(true)}>
                  <Timer className="me-1 h-3 w-3" />  {ui("View once")} </Button>
              </div>
            </div>
            <Button type="button" size="icon" variant="ghost" onClick={clearFile} aria-label={ui("Remove attachment")}><X className="h-4 w-4" /></Button>
          </div>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); if (canSend) mut.mutate(); }}
          className="flex items-center gap-2 border-t border-border/70 bg-card/95 p-3 sm:p-4"
        >
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
          <Button type="button" size="icon" variant="outline" onClick={() => fileRef.current?.click()} aria-label={ui("Add photo or video")}>
            <Paperclip className="h-4 w-4" />
          </Button>
          <Input
            value={text}
            onChange={(e) => { setText(e.target.value); setWarning(null); broadcastTyping(); }}
            placeholder={t("messages.placeholder")}
          />
          <Button type="submit" size="icon" disabled={!canSend}>
            {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      </Card>

      <Dialog open={!!viewer} onOpenChange={(o) => { if (!o) setViewer(null); }}>
        <DialogContent className="max-w-3xl p-2">
          <DialogTitle className="sr-only">{ui("Media")}</DialogTitle>
          {viewer?.once && <p className="px-2 text-xs text-muted-foreground">{ui("View once — this disappears when you close it.")}</p>}
          {viewer && (viewer.type.startsWith("video/") ? (
            <video src={viewer.url} controls autoPlay playsInline className="max-h-[80vh] w-full" />
          ) : (
            <img src={viewer.url} alt={ui("Shared media")} className="max-h-[80vh] w-full object-contain" onContextMenu={(e) => viewer.once && e.preventDefault()} />
          ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}
