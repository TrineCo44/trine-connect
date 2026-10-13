import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Camera, IdCard, ScanFace, Wifi } from "lucide-react";
import { startVerification } from "@/lib/verification.functions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const COUNTRIES = [
  { code: "EG", label: "identityVerification.countries.EG" },
  { code: "KE", label: "identityVerification.countries.KE" },
  { code: "NG", label: "identityVerification.countries.NG" },
  { code: "SS", label: "identityVerification.countries.SS" },
  { code: "SD", label: "identityVerification.countries.SD" },
] as const;

export function VerificationModal({ verified, status }: { verified: boolean; status?: string | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState<(typeof COUNTRIES)[number]["code"]>("EG");
  const [busy, setBusy] = useState(false);
  const start = useServerFn(startVerification);

  if (verified) return <Button className="mt-5" disabled>{t("identityVerification.verified")}</Button>;

  const launch = async () => {
    setBusy(true);
    try {
      const r = await start({ data: { countryCode: country } });
      if (r.ok) { window.location.href = r.url; return; }
      toast.error(
        r.reason === "not_configured" ? t("identityVerification.notConfigured")
        : r.reason === "already_verified" ? t("identityVerification.alreadyVerified")
        : t("identityVerification.startError"),
      );
    } catch {
      toast.error(t("identityVerification.connectionError"));
    }
    setBusy(false);
  };

  return (
    <>
      <Button className="mt-5" onClick={() => setOpen(true)}>
        {status === "pending" ? t("identityVerification.restart") : status === "rejected" ? t("identityVerification.retry") : t("identityVerification.start")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("identityVerification.title")}</DialogTitle>
            <DialogDescription>{t("identityVerification.description")}</DialogDescription>
          </DialogHeader>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3"><IdCard className="h-5 w-5 shrink-0 text-primary" /> {t("identityVerification.documentPhoto")}</li>
            <li className="flex gap-3"><ScanFace className="h-5 w-5 shrink-0 text-primary" /> {t("identityVerification.liveness")}</li>
            <li className="flex gap-3"><Camera className="h-5 w-5 shrink-0 text-primary" /> {t("identityVerification.camera")}</li>
            <li className="flex gap-3"><Wifi className="h-5 w-5 shrink-0 text-primary" /> {t("identityVerification.weakConnection")}</li>
          </ul>
          <div>
            <Label>{t("identityVerification.documentCountry")}</Label>
            <Select value={country} onValueChange={(v) => setCountry(v as typeof country)}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>{COUNTRIES.map((c) => <SelectItem key={c.code} value={c.code}>{t(c.label)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button onClick={launch} disabled={busy} className="w-full">{busy ? t("identityVerification.opening") : t("identityVerification.continue")}</Button>
          <p className="text-xs text-muted-foreground">{t("identityVerification.checkedBy")} {t("identityVerification.trustNote")}</p>
        </DialogContent>
      </Dialog>
    </>
  );
}
