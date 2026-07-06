import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getMyProfile, updateProfile, addRole } from "@/lib/marketplace.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const CURRENCIES = ["EGP", "USD", "AED", "SAR", "KES", "NGN"];

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const meFn = useServerFn(getMyProfile);
  const saveFn = useServerFn(updateProfile);
  const roleFn = useServerFn(addRole);
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => meFn() });

  const [form, setForm] = useState<any>(null);
  useEffect(() => {
    if (me && !form) {
      setForm({
        display_name: me.profile?.display_name ?? "",
        headline: me.profile?.headline ?? "",
        country: me.profile?.country ?? "",
        language: me.profile?.language ?? "en",
        bio: me.freelancer?.bio ?? "",
        skills: (me.freelancer?.skills ?? []).join(", "),
        hourly_rate: me.freelancer?.hourly_rate ?? "",
        hourly_rate_currency: me.freelancer?.hourly_rate_currency ?? "EGP",
        portfolio_urls: (me.freelancer?.portfolio_urls ?? []).join("\n"),
        years_experience: me.freelancer?.years_experience ?? "",
        languages: (me.freelancer?.languages ?? []).join(", "),
      });
    }
  }, [me, form]);

  const isFreelancer = me?.roles?.includes("freelancer");
  const isClient = me?.roles?.includes("client");

  const mut = useMutation({
    mutationFn: async () => saveFn({ data: {
      display_name: form.display_name, headline: form.headline || null, country: form.country || null, language: form.language,
      bio: form.bio || null,
      skills: form.skills ? form.skills.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
      hourly_rate: form.hourly_rate ? Number(form.hourly_rate) : null,
      hourly_rate_currency: form.hourly_rate_currency,
      portfolio_urls: form.portfolio_urls ? form.portfolio_urls.split("\n").map((s: string) => s.trim()).filter(Boolean) : [],
      years_experience: form.years_experience ? Number(form.years_experience) : null,
      languages: form.languages ? form.languages.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
    } }),
    onSuccess: () => { toast.success(t("profile.saved")); qc.invalidateQueries({ queryKey: ["me"] }); },
    onError: (e: any) => toast.error(e?.message ?? t("common.error")),
  });

  if (!form) return <div className="p-10 text-muted-foreground">{t("common.loading")}</div>;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-bold">{t("profile.title")}</h1>

      <div className="mt-4 flex flex-wrap gap-2">
        {!isFreelancer && <Button variant="outline" size="sm" onClick={async () => { await roleFn({ data: { role: "freelancer" } }); qc.invalidateQueries({ queryKey: ["me"] }); }}>{t("profile.becomeFreelancer")}</Button>}
        {!isClient && <Button variant="outline" size="sm" onClick={async () => { await roleFn({ data: { role: "client" } }); qc.invalidateQueries({ queryKey: ["me"] }); }}>{t("profile.becomeClient")}</Button>}
      </div>

      <Card className="mt-6 space-y-4 p-6">
        <div><Label>{t("profile.displayName")}</Label><Input className="mt-1.5" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></div>
        <div><Label>{t("profile.headline")}</Label><Input className="mt-1.5" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>{t("profile.country")}</Label><Input className="mt-1.5" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
          <div>
            <Label>{t("profile.language")}</Label>
            <Select value={form.language} onValueChange={(v) => setForm({ ...form, language: v })}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="ar">العربية</SelectItem></SelectContent>
            </Select>
          </div>
        </div>

        {isFreelancer && (
          <>
            <div><Label>{t("profile.bio")}</Label><Textarea rows={4} className="mt-1.5" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
            <div><Label>{t("profile.skills")}</Label><Input className="mt-1.5" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2"><Label>{t("profile.hourlyRate")}</Label><Input type="number" className="mt-1.5" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })} /></div>
              <div>
                <Label>{t("jobs.fieldCurrency")}</Label>
                <Select value={form.hourly_rate_currency} onValueChange={(v) => setForm({ ...form, hourly_rate_currency: v })}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>{t("profile.yearsExperience")}</Label><Input type="number" className="mt-1.5" value={form.years_experience} onChange={(e) => setForm({ ...form, years_experience: e.target.value })} /></div>
            <div><Label>{t("profile.languages")}</Label><Input className="mt-1.5" value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} /></div>
            <div><Label>{t("profile.portfolioUrls")}</Label><Textarea rows={3} className="mt-1.5" value={form.portfolio_urls} onChange={(e) => setForm({ ...form, portfolio_urls: e.target.value })} /></div>
          </>
        )}

        <Button className="w-full shadow-soft" disabled={mut.isPending} onClick={() => mut.mutate()}>
          {mut.isPending ? t("profile.saving") : t("profile.save")}
        </Button>
      </Card>
    </div>
  );
}
