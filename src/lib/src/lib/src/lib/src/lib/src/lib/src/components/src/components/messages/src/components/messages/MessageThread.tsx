// src/components/messages/MessageThread.tsx
import { useEffect, useRef, useState } from "react";
import {
  Message,
  getMessagesForJob,
  sendMessage,
  markThreadRead,
  subscribeToJobMessages,
} from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface MessageThreadProps {
  jobId: string;
  currentUserId: string;
  otherUserId: string;
  otherUserName: string;
}

export function MessageThread({ jobId, currentUserId, otherUserId, otherUserName }: MessageThreadProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      const data = await getMessagesForJob(jobId);
      if (active) {
        setMessages(data);
        setLoading(false);
      }
      await markThreadRead(jobId, currentUserId);
    }
    load();

    const unsubscribe = subscribeToJobMessages(jobId, (msg) => {
      setMessages((prev) => [...prev, msg]);
      if (msg.recipient_id === currentUserId) {
        markThreadRead(jobId, currentUserId);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [jobId, currentUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend() {
    const content = draft.trim();
    if (!content) return;
    setDraft("");
    await sendMessage(jobId, currentUserId, otherUserId, content);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <p className="text-sm font-medium text-foreground">{otherUserName}</p>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading messages…</p>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_id === currentUserId;
            return (
              <div key={m.id} className={cn("flex", isMine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[75%] rounded-lg px-3 py-2 text-sm",
                    isMine
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  )}
                >
                  <p>{m.content}</p>
                  <p className="mt-1 text-[10px] opacity-70">
                    {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="flex items-center gap-2 border-t border-border p-3">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSend();
          }}
          placeholder="Type a message…"
          className="flex-1"
        />
        <Button onClick={handleSend} disabled={!draft.trim()}>
          Send
        </Button>
      </div>
    </div>
  );
}
