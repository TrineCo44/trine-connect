// src/components/messages/ConversationList.tsx
import { Conversation } from "@/lib/messages";
import { cn } from "@/lib/utils";

interface ConversationListProps {
  conversations: Conversation[];
  activeJobId: string | null;
  onSelect: (jobId: string) => void;
}

export function ConversationList({ conversations, activeJobId, onSelect }: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-muted-foreground">
        No conversations yet.
      </div>
    );
  }

  return (
    <div className="flex flex-col divide-y divide-border">
      {conversations.map((c) => (
        <button
          key={c.jobId}
          onClick={() => onSelect(c.jobId)}
          className={cn(
            "flex items-start justify-between gap-2 p-4 text-left transition-colors hover:bg-muted/50",
            activeJobId === c.jobId && "bg-muted"
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{c.otherUserName}</p>
            <p className="truncate text-xs text-muted-foreground">{c.lastMessage}</p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="text-[10px] text-muted-foreground">
              {new Date(c.lastMessageAt).toLocaleDateString()}
            </span>
            {c.unreadCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                {c.unreadCount}
              </span>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}
