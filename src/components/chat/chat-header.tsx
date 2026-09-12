import { formatLastSeen, type PresenceState } from "@/hooks/use-chat-presence";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ShieldCheck } from "lucide-react";

export interface ChatHeaderProps {
  name: string;
  avatarUrl?: string | null;
  status: PresenceState;
  escrowProtected?: boolean;
}

export function ChatHeader({ name, avatarUrl, status, escrowProtected }: ChatHeaderProps) {
  const statusText = status.isTyping
    ? "Typing…"
    : status.isOnline
      ? "Active now"
      : formatLastSeen(status.lastSeenAt) || "Offline";

  return (
    <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
      <div className="relative">
        <Avatar className="h-10 w-10">
          {avatarUrl ? <AvatarImage src={avatarUrl} alt={name} /> : null}
          <AvatarFallback>{(name || "?").slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
        {status.isOnline && (
          <span className="absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
        )}
      </div>
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-semibold text-foreground">{name}</span>
        <span className={`text-xs ${status.isTyping ? "font-medium text-emerald-500" : "text-muted-foreground"}`}>
          {statusText}
        </span>
      </div>
      {escrowProtected && (
        <span className="ms-auto inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground">
          <ShieldCheck className="h-3 w-3 text-emerald-500" />
          Escrow active
        </span>
      )}
    </div>
  );
}
