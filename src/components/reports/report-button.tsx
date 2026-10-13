import { useUi } from "@/i18n/ui";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { useServerFn } from "@tanstack/react-start";
import { createReport } from "@/lib/reports.functions";
import { REPORT_REASONS } from "@/lib/reports";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Flag } from "lucide-react";

export function ReportButton({ userId, jobId, label }: { userId?: string; jobId?: string; label?: string }) {
  const ui = useUi();
  const { t } = useTranslation();
  const fn = useServerFn(createReport);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(REPORT_REASONS[0].value);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await fn({ data: {
        reported_user_id: userId ?? null,
        reported_job_id: jobId ?? null,
        reason: reason as any,
        note: note || undefined,
      } });
      toast.success(t("report.submitted"));
      setOpen(false); setNote("");
    } catch (e: any) {
      toast.error(e?.message ?? ui("Error"));
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          <Flag className="me-1 h-3.5 w-3.5" />{label ?? t("report.action")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("report.title")}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{t("report.hint")}</p>
        <div className="space-y-3">
          <div>
            <Label>{t("report.reason")}</Label>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {REPORT_REASONS.map((r) => (
                <Button key={r.value} type="button" size="sm"
                  variant={reason === r.value ? "default" : "outline"}
                  className="justify-start text-xs"
                  onClick={() => setReason(r.value)}>
                  {t(r.labelKey)}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <Label>{t("report.note")}</Label>
            <Textarea rows={3} className="mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("report.notePh")} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
          <Button variant="destructive" disabled={busy} onClick={submit}>{t("report.submit")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
