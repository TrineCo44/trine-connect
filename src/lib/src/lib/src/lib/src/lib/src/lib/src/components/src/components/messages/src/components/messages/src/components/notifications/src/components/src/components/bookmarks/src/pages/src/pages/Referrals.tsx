// src/pages/Referrals.tsx
import { useEffect, useState } from "react";
import { getOrCreateReferralCode, getReferralStats, Referral } from "@/lib/referrals";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export default function ReferralsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [code, setCode] = useState<string>("");
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  useEffect(() => {
    if (!userId) return;
    getOrCreateReferralCode(userId).then(setCode);
    getReferralStats(userId).then(setReferrals);
  }, [userId]);

  const shareLink = code ? `${window.location.origin}/signup?ref=${code}` : "";

  function handleCopy() {
    navigator.clipboard.writeText(shareLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const rewarded = referrals.filter((r) => r.status === "rewarded").length;
  const signedUp = referrals.filter((r) => r.status !== "pending").length;

  return (
    <div className="mx-auto max-w-lg space-y-6 p-6">
      <div>
        <h1 className="text-lg font-semibold text-foreground">Invite friends to Trine</h1>
        <p className="text-sm text-muted-foreground">
          Share your link — when someone signs up and completes their first job, you both get rewarded.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <p className="mb-2 text-xs text-muted-foreground">Your referral link</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 truncate rounded bg-muted px-3 py-2 text-xs">{shareLink}</code>
          <Button size="sm" onClick={handleCopy}>
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-lg border border-border p-4 text-center">
          <p className="text-2xl font-semibold text-foreground">{signedUp}</p>
          <p className="text-xs text-muted-foreground">Signed up</p>
        </div>
        <div className="rounded-lg border border-border p-4 text-center">
          <p className="text-2xl font-semibold text-foreground">{rewarded}</p>
          <p className="text-xs text-muted-foreground">Rewarded</p>
        </div>
      </div>
    </div>
  );
}
