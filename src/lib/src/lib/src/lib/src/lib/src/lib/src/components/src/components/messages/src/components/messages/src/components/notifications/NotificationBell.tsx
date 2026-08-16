// src/components/notifications/NotificationBell.tsx
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import {
  AppNotification,
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  subscribeToNotifications,
} from "@/lib/notifications";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNavigate } from "react-router-dom";

interface NotificationBellProps {
  userId: string;
}

export function NotificationBell({ userId }: NotificationBellProps) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    getNotifications(userId).then(setNotifications);
    getUnreadCount(userId).then(setUnread);

    const unsubscribe = subscribeToNotifications(userId, (n) => {
      setNotifications((prev) => [n, ...prev].slice(0, 20));
      setUnread((prev) => prev + 1);
    });

    return unsubscribe;
  }, [userId]);

  async function handleClick(n: AppNotification) {
    if (!n.read) {
      await markNotificationRead(n.id);
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnread((prev) => Math.max(0, prev - 1));
    }
    if (n.related_job_id) {
      navigate(`/jobs/${n.related_job_id}`); // adjust route to match your app's routing
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="relative">
        <Bell size={18} className="text-muted-foreground" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        {notifications.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">No notifications yet.</div>
        ) : (
          notifications.map((n) => (
            <DropdownMenuItem
              key={n.id}
              onClick={() => handleClick(n)}
              className={n.read ? "opacity-60" : ""}
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-sm">{n.message}</span>
                <span className="text-[10px] text-muted-foreground">
                  {new Date(n.created_at).toLocaleString()}
                </span>
              </div>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
