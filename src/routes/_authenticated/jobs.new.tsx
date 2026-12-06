import { useUi } from "@/i18n/ui";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { createJob } from "@/lib/marketplace.functions";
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
  const [form, setForm] = useState({
    title: "", description: "", category: JOB_CATEGORIES[0] as string,
    skills_required: "", budget_type: "fixed" as "fixed" | "milestone",
    budget_min: 0, budget_max: 0, currency: "USD" as (typeof CURRENCIES)[number], deadline: "",
    company_name: "", company_website: "", company_size: "", company_description: "",
  });

  const mut = useMutation({
    mutationFn: async () => fn({ data: {
      title: form.title, description: form.description, category: form.category,
      skills_required: form.skills_required.split(",").map((s) => s.trim()).filter(Boolean),
      budget_type: form.budget_type, budget_min: Number(form.budget_min), budget_max: Number(form.budget_max),
      currency: form.currency, deadline: form.deadline || null,
      company_name: form.company_name.trim() || null,
      company_website: form.company_website.trim() || null,
      company_size: form.company_size.trim() || null,
      company_description: form.company_description.trim() || null,
    } }),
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

        <Button className="w-full shadow-soft" disabled={mut.isPending || !form.title || !form.description} onClick={() => mut.mutate()}>
          {mut.isPending ? t("jobs.publishing") : t("jobs.publish")}
        </Button>
      </Card>
    </div>
  );
}
