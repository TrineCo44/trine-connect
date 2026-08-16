// src/components/bookmarks/BookmarkButton.tsx
import { useEffect, useState } from "react";
import { Bookmark } from "lucide-react";
import { isBookmarked, addBookmark, removeBookmark } from "@/lib/bookmarks";
import { cn } from "@/lib/utils";

interface BookmarkButtonProps {
  userId: string;
  jobId: string;
}

export function BookmarkButton({ userId, jobId }: BookmarkButtonProps) {
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    isBookmarked(userId, jobId).then(setSaved);
  }, [userId, jobId]);

  async function toggle() {
    if (loading) return;
    setLoading(true);
    try {
      if (saved) {
        await removeBookmark(userId, jobId);
        setSaved(false);
      } else {
        await addBookmark(userId, jobId);
        setSaved(true);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={loading}
      aria-label={saved ? "Remove bookmark" : "Save job"}
      className="text-muted-foreground transition-colors hover:text-primary"
    >
      <Bookmark size={18} className={cn(saved && "fill-primary text-primary")} />
    </button>
  );
}
