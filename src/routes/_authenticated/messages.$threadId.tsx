import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, useRef } from "react";
import { listMessages, sendMessage, getThread } from "@/lib/messaging.functions";
import { scanMessage } from "@/lib/message-scanner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useChatPresence } from "@/hooks/use-chat-presence";
import { ChatHeader } from "@/components/chat/chat-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { Send, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/_authenticated/messages/$threadId")({
  component: Thread,
});

function Thread() {
  const { threadId } = Route.useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const fn = useServerFn(listMessages);
  const sendFn = useServerFn(sendMessage);
  const threadFn = useServerFn(getThread);
  const { data: msgs } = useQuery({ queryKey: ["thread", threadId], queryFn: () => fn({ data: { thread_id: threadId } }) });
  const { data: thread } = useQuery({ queryKey: ["thread-meta", threadId], queryFn: () => threadFn({ data: { thread_id: threadId } }) });
  const [text, setText] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { theirStatus, broadcastTyping } = useChatPresence(threadId, user?.id, thread?.otherId);

  useEffect(() => {
    const channel = supabase
      .channel(`thread:${threadId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` }, () => {
        qc.invalidateQueries({ queryKey: ["thread", threadId] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [threadId, qc]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const escrowProtected = !!thread?.escrowProtected;
  const liveScan = text.trim() ? scanMessage(text) : null;
  const willFilter = !escrowProtected && !!liveScan?.flagged;

  const mut = useMutation({
    mutationFn: async () => sendFn({ data: { thread_id: threadId, body: text } }),
    onSuccess: (res) => {
      setText("");
      setWarning((res as { warning?: string | null })?.warning ?? null);
      qc.invalidateQueries({ queryKey: ["thread", threadId] });
    },
    onError: (e: unknown) => setWarning(e instanceof Error ? e.message : null),
  });

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-3xl flex-col px-4 py-6 sm:px-6">
      <Card className="flex flex-1 flex-col overflow-hidden p-0">
        <ChatHeader
          name={thread?.other?.display_name ?? "—"}
          avatarUrl={thread?.other?.avatar_url}
          status={theirStatus}
          escrowProtected={escrowProtected}
        />
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {(msgs ?? []).map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {m.body}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {(warning || willFilter) && (
          <div className="flex items-start gap-2 border-t border-border bg-muted/60 px-4 py-2 text-xs text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <span>
              {warning ??
                "Contact details and off-platform payment info are hidden until a contract is funded. Keeping payments in Trine escrow is what protects you."}
            </span>
          </div>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); if (text.trim()) mut.mutate(); }}
          className="flex items-center gap-2 border-t border-border p-3"
        >
          <Input
            value={text}
            onChange={(e) => { setText(e.target.value); setWarning(null); broadcastTyping(); }}
            placeholder={t("messages.placeholder")}
          />
          <Button type="submit" size="icon" disabled={!text.trim() || mut.isPending}><Send className="h-4 w-4" /></Button>
        </form>
      </Card>
    </div>
  );
}
