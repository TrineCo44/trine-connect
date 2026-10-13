import { useUi } from "@/i18n/ui";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getDeliveryUploadUrl, submitWork, requestChanges } from "@/lib/work.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Upload, Paperclip, X, RotateCcw } from "lucide-react";

export function SubmitWorkDialog({ milestoneId, revision, onDone }: { milestoneId: string; revision: number; onDone: () => void }) {
  const ui = useUi();
  const urlFn = useServerFn(getDeliveryUploadUrl);
  const submitFn = useServerFn(submitWork);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [links, setLinks] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      const uploaded = [];
      for (const f of files) {
        if (f.size > 50 * 1024 * 1024) throw new Error(ui("{{name}} is larger than 50 MB", { name: f.name }));
        const { path, token } = await urlFn({ data: { milestone_id: milestoneId, name: f.name } });
        const { error } = await supabase.storage.from("deliverables").uploadToSignedUrl(path, token, f);
        if (error) throw new Error(error.message);
        uploaded.push({ path, name: f.name, size: f.size });
      }
      const linkList = links.split(/\s+/).map((l) => l.trim()).filter(Boolean);
      await submitFn({ data: { milestone_id: milestoneId, note, links: linkList, files: uploaded } });
      toast.success(ui("Work submitted — the client has been notified"));
      setOpen(false); setNote(""); setLinks(""); setFiles([]); onDone();
    } catch (e: any) {
      toast.error(e?.message ?? ui("Could not submit work"));
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Upload className="me-1 h-3.5 w-3.5" /> {revision > 0 ? ui("Submit revision #{{number}}", { number: revision }) : ui("Submit work")}</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{ui("Submit deliverables")}</DialogTitle>
          <DialogDescription>{ui("The client will review and either approve (releasing payment) or ask for changes.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>{ui("What did you deliver?")}</Label>
            <Textarea className="mt-1.5" rows={4} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={ui("Summary of the work, how to use it, anything the client should check…")} />
          </div>
          <div>
            <Label>{ui("Links (Figma, GitHub, Drive…) — one per line")}</Label>
            <Textarea className="mt-1.5" rows={2} value={links} onChange={(e) => setLinks(e.target.value)} placeholder="https://…" />
          </div>
          <div>
            <Label>{ui("Files (up to 10, 50 MB each)")}</Label>
            <label className="mt-1.5 flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground hover:border-primary">
              <Paperclip className="h-4 w-4" />  {ui("Choose files")} <Input type="file" multiple className="hidden" onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 10))} />
            </label>
            {files.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between rounded bg-muted/60 px-2 py-1">
                    <span className="truncate">{f.name} · {(f.size / 1048576).toFixed(1)}  {ui("MB")}</span>
                    <button type="button" aria-label={ui("Remove")} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="h-3.5 w-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button className="w-full" disabled={busy || note.trim().length < 5} onClick={send}>{busy ? ui("Uploading…") : ui("Submit for review")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RequestChangesDialog({ milestoneId, onDone }: { milestoneId: string; onDone: () => void }) {
  const ui = useUi();
  const fn = useServerFn(requestChanges);
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><RotateCcw className="me-1 h-3.5 w-3.5" />  {ui("Request changes")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ui("Request changes")}</DialogTitle>
          <DialogDescription>{ui("Funds stay safely in escrow while the freelancer revises.")}</DialogDescription>
        </DialogHeader>
        <Textarea rows={5} maxLength={4000} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder={ui("Be specific: what should change and why?")} />
        <Button disabled={busy || feedback.trim().length < 10} onClick={async () => {
          setBusy(true);
          try { await fn({ data: { milestone_id: milestoneId, feedback } }); toast.success(ui("Revision requested")); setOpen(false); setFeedback(""); onDone(); }
          catch (e: any) { toast.error(e?.message ?? ui("Failed")); } finally { setBusy(false); }
        }}>{ui("Send feedback")}</Button>
      </DialogContent>
    </Dialog>
  );
}
