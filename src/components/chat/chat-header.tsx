import { useUi } from "@/i18n/ui";
import { Link } from "@tanstack/react-router";
import { formatLastSeen, type PresenceState } from "@/hooks/use-chat-presence";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ShieldCheck } from "lucide-react";

export interface ChatHeaderProps {
  name: string;
  avatarUrl?: string | null;
  status: PresenceState;
  escrowProtected?: boolean;
  profileId?: string | null;
  profileRole?: "client" | "freelancer";
}

export function ChatHeader({ name, avatarUrl, status, escrowProtected, profileId, profileRole }: ChatHeaderProps) {
  const ui = useUi();
  const statusText = status.isTyping
    ? ui("Typing…")
    : status.isOnline
      ? ui("Active now")
      : formatLastSeen(status.lastSeenAt) || ui("Offline");

  const avatar = (
    <div className="relative shrink-0">
      <Avatar className="h-11 w-11 ring-2 ring-primary/40 transition hover:ring-primary">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt={name} className="object-cover" /> : null}
        <AvatarFallback>{(name || "?").slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      {status.isOnline && (
        <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full border-2 border-card bg-success" />
      )}
    </div>
  );

  return (
    <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
      {profileId ? (
        <Link
          to={profileRole === "client" ? "/clients/$id" : "/freelancers/$id"}
          params={{ id: profileId }}
          className="flex min-w-0 items-center gap-3 rounded-lg"
          aria-label={ui("Open {{name}}'s profile", { name })}
        >
          {avatar}
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-foreground hover:underline">{name}</span>
            <span className={`text-xs ${status.isTyping ? "font-medium text-success" : "text-muted-foreground"}`}>
              {statusText}
            </span>
          </div>
        </Link>
      ) : (
        <div className="flex min-w-0 items-center gap-3">
          {avatar}
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">{name}</span>
            <span className="text-xs text-muted-foreground">{statusText}</span>
          </div>
        </div>
      )}
      {escrowProtected && (
        <span className="ms-auto inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground">
          <ShieldCheck className="h-3 w-3 text-success" />
           {ui("Escrow active")} </span>
      )}
    </div>
  );
}
