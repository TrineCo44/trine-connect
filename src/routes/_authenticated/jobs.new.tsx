import { useUi } from "@/i18n/ui";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Paperclip, X, FileImage } from "lucide-react";
import { useTranslation } from "@/i18n/use-translation";
import { createJob, getJobAttachmentUploadUrl } from "@/lib/marketplace.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";

import { JOB_CATEGORIES } from "@/lib/categories";

const CURRENCIES = ["USD", "EGP", "AED", "SAR", "KES", "NGN"] as const;


export const Route = createFileRoute("/_authenticated/jobs/new")({
  head: () => ({
    meta: [
      { title: "Post a Job — Trine" },
      { name: "description", content: "Describe your project, set a budget and deadline, and receive proposals from vetted freelancers on Trine." },
      { property: "og:title", content: "Post a Job — Trine" },
      { property: "og:description", content: "Describe your project, set a budget and deadline, and receive proposals from vetted freelancers on Trine." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PostJob,
});

function PostJob() {
  const ui = useUi();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const fn = useServerFn(createJob);
  const uploadUrlFn = useServerFn(getJobAttachmentUploadUrl);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: "", description: "", category: JOB_CATEGORIES[0] as string,
    skills_required: "", budget_type: "fixed" as "fixed" | "milestone",
    budget_min: 0, budget_max: 0, currency: "USD" as (typeof CURRENCIES)[number], deadline: "",
    company_name: "", company_website: "", company_size: "", company_description: "",
  });

  const mut = useMutation({
    mutationFn: async () => {
      setUploading(true);
      try {
        const attachments: { path: string; name: string; size: number; content_type: string }[] = [];
        for (const file of files) {
          const { path, token } = await uploadUrlFn({ data: { name: file.name, content_type: file.type, size: file.size } });
          const { error } = await supabase.storage.from("deliverables").uploadToSignedUrl(path, token, file, { contentType: file.type });
          if (error) throw new Error(error.message);
          attachments.push({ path, name: file.name, size: file.size, content_type: file.type });
        }
        return await fn({ data: {
          title: form.title, description: form.description, category: form.category,
          skills_required: form.skills_required.split(",").map((s) => s.trim()).filter(Boolean),
          budget_type: form.budget_type, budget_min: Number(form.budget_min), budget_max: Number(form.budget_max),
          currency: form.currency, deadline: form.deadline || null,
          company_name: form.company_name.trim() || null,
          company_website: form.company_website.trim() || null,
          company_size: form.company_size.trim() || null,
          company_description: form.company_description.trim() || null,
          attachments,
        } });
      } finally { setUploading(false); }
    },
    onSuccess: (r) => { toast.success(t("proposal.success")); navigate({ to: "/jobs/$jobId", params: { jobId: r.id } }); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{t("jobs.postJobTitle")}</h1>
      <p className="mt-2 text-muted-foreground">{t("jobs.postJobSubtitle")}</p>

      <Card className="mt-6 space-y-5 p-6">
        <div>
          <Label htmlFor="title">{t("jobs.fieldTitle")}</Label>
          <Input id="title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t("jobs.fieldTitlePh")} className="mt-1.5" />
        </div>
        <div>
          <Label htmlFor="desc">{t("jobs.fieldDescription")}</Label>
          <Textarea id="desc" rows={6} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={t("jobs.fieldDescriptionPh")} className="mt-1.5" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>{t("jobs.fieldCategory")}</Label>
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>{JOB_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{ui(c)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("jobs.fieldBudgetType")}</Label>
            <Select value={form.budget_type} onValueChange={(v: any) => setForm({ ...form, budget_type: v })}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">{t("jobs.fieldBudgetTypeFixed")}</SelectItem>
                <SelectItem value="milestone">{ui("Milestone-based")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

        </div>
        <div>
          <Label htmlFor="skills">{t("jobs.fieldSkills")}</Label>
          <Input id="skills" value={form.skills_required} onChange={(e) => setForm({ ...form, skills_required: e.target.value })} placeholder={t("jobs.fieldSkillsPh")} className="mt-1.5" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label htmlFor="min">{t("jobs.fieldBudgetMin")}</Label>
            <Input id="min" type="number" min={0} value={form.budget_min || ""} onChange={(e) => setForm({ ...form, budget_min: Number(e.target.value) })} className="mt-1.5" />
          </div>
          <div>
            <Label htmlFor="max">{t("jobs.fieldBudgetMax")}</Label>
            <Input id="max" type="number" min={0} value={form.budget_max || ""} onChange={(e) => setForm({ ...form, budget_max: Number(e.target.value) })} className="mt-1.5" />
          </div>
          <div>
            <Label>{t("jobs.fieldCurrency")}</Label>
            <Select value={form.currency} onValueChange={(v: any) => setForm({ ...form, currency: v })}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{ui(c)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="deadline">{t("jobs.fieldDeadline")}</Label>
          <Input id="deadline" type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="mt-1.5" />
        </div>

        <div className="space-y-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4">
          <div><h2 className="font-semibold">{ui("Reference images and files")}</h2><p className="mt-1 text-xs text-muted-foreground">{ui("Attach logo examples, sketches, brand guides or project documents. Up to 10 files, 10 MB each. PNG, JPG, WEBP and PDF.")}</p></div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm font-medium hover:border-primary"><Paperclip className="h-4 w-4" />{ui("Add images or files")}<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" multiple className="hidden" onChange={(e) => { const selected = Array.from(e.target.files ?? []); const valid = selected.filter(f => ["image/png","image/jpeg","image/webp","application/pdf"].includes(f.type) && f.size <= 10*1024*1024); if (valid.length !== selected.length) toast.error(ui("Only PNG, JPG, WEBP and PDF files up to 10 MB are allowed.")); setFiles(current => [...current, ...valid].slice(0,10)); e.currentTarget.value = ""; }} /></label>
          {files.map((file, index) => <div key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-md bg-background px-3 py-2 text-sm"><FileImage className="h-4 w-4 shrink-0 text-primary"/><span className="min-w-0 flex-1 truncate">{file.name} · {(file.size/1048576).toFixed(1)} MB</span><button type="button" aria-label={ui("Remove file")} onClick={() => setFiles(current => current.filter((_, i) => i !== index))}><X className="h-4 w-4"/></button></div>)}
        </div>

        <div className="space-y-4 rounded-xl border border-border/70 bg-muted/20 p-4">
          <div>
            <h2 className="font-semibold">{ui("Company details (optional)")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{ui("Add your company information to this job post, or leave every field blank.")}</p>
          </div>
          <div>
            <Label htmlFor="company-name">{ui("Company name")}</Label>
            <Input id="company-name" maxLength={120} value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} placeholder={ui("e.g. Acme Studio")} className="mt-1.5" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="company-website">{ui("Company website")}</Label>
              <Input id="company-website" type="url" maxLength={500} value={form.company_website} onChange={(e) => setForm({ ...form, company_website: e.target.value })} placeholder="https://" className="mt-1.5" />
            </div>
            <div>
              <Label htmlFor="company-size">{ui("Company size")}</Label>
              <Input id="company-size" maxLength={40} value={form.company_size} onChange={(e) => setForm({ ...form, company_size: e.target.value })} placeholder={ui("e.g. 1–10 employees")} className="mt-1.5" />
            </div>
          </div>
          <div>
            <Label htmlFor="company-description">{ui("About the company")}</Label>
            <Textarea id="company-description" rows={3} maxLength={1000} value={form.company_description} onChange={(e) => setForm({ ...form, company_description: e.target.value })} placeholder={ui("A short introduction to your company")} className="mt-1.5" />
          </div>
        </div>

        <Button className="w-full shadow-soft" disabled={mut.isPending || uploading || !form.title || !form.description} onClick={() => mut.mutate()}>
          {mut.isPending || uploading ? ui("Uploading and publishing…") : t("jobs.publish")}
        </Button>
      </Card>
    </div>
  );
}
