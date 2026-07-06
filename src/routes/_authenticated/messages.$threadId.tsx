import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, useRef } from "react";
import { listMessages, sendMessage } from "@/lib/messaging.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { Send } from "lucide-react";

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
  const { data: msgs } = useQuery({ queryKey: ["thread", threadId], queryFn: () => fn({ data: { thread_id: threadId } }) });
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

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

  const mut = useMutation({
    mutationFn: async () => sendFn({ data: { thread_id: threadId, body: text } }),
    onSuccess: () => { setText(""); qc.invalidateQueries({ queryKey: ["thread", threadId] }); },
  });

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-3xl flex-col px-4 py-6 sm:px-6">
      <Card className="flex flex-1 flex-col overflow-hidden">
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
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) mut.mutate(); }} className="flex items-center gap-2 border-t border-border p-3">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("messages.placeholder")} />
          <Button type="submit" size="icon" disabled={!text.trim() || mut.isPending}><Send className="h-4 w-4" /></Button>
        </form>
      </Card>
    </div>
  );
}
