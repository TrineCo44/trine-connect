import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Camera, IdCard, ScanFace, Wifi } from "lucide-react";
import { startVerification } from "@/lib/verification.functions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const COUNTRIES = [
  { code: "EG", label: "Egypt — National ID" },
  { code: "KE", label: "Kenya — National ID" },
  { code: "NG", label: "Nigeria — National ID" },
  { code: "SS", label: "South Sudan — Passport" },
  { code: "SD", label: "Sudan — Passport" },
] as const;

export function VerificationModal({ verified, status }: { verified: boolean; status?: string | null }) {
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState<(typeof COUNTRIES)[number]["code"]>("EG");
  const [busy, setBusy] = useState(false);
  const start = useServerFn(startVerification);

  if (verified) return <Button className="mt-5" disabled>ID verified</Button>;

  const launch = async () => {
    setBusy(true);
    try {
      const r = await start({ data: { countryCode: country } });
      if (r.ok) { window.location.href = r.url; return; }
      toast.error(
        r.reason === "not_configured" ? "ID verification isn't switched on yet. Please try again soon."
        : r.reason === "already_verified" ? "You're already verified."
        : "Couldn't start verification. Please try again.",
      );
    } catch {
      toast.error("Connection problem. Please try again.");
    }
    setBusy(false);
  };

  return (
    <>
      <Button className="mt-5" onClick={() => setOpen(true)}>
        {status === "pending" ? "Verification in review — restart" : status === "rejected" ? "Try verification again" : "Start ID verification"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Verify your identity</DialogTitle>
            <DialogDescription>Takes about 2 minutes. Works on your phone's browser.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3"><IdCard className="h-5 w-5 shrink-0 text-primary" /> Photo of your ID or passport</li>
            <li className="flex gap-3"><ScanFace className="h-5 w-5 shrink-0 text-primary" /> Live selfie check (move your head when asked)</li>
            <li className="flex gap-3"><Camera className="h-5 w-5 shrink-0 text-primary" /> Allow camera access when your browser asks</li>
            <li className="flex gap-3"><Wifi className="h-5 w-5 shrink-0 text-primary" /> Weak connection? Photos upload after capture — stay on the page</li>
          </ul>
          <div>
            <Label>Document country</Label>
            <Select value={country} onValueChange={(v) => setCountry(v as typeof country)}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>{COUNTRIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button onClick={launch} disabled={busy} className="w-full">{busy ? "Opening camera…" : "Continue"}</Button>
          <p className="text-xs text-muted-foreground">Checked securely by Smile ID. Approval adds +10 trust and unlocks country editing.</p>
        </DialogContent>
      </Dialog>
    </>
  );
}
