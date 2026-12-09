import { useUi } from "@/i18n/ui";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { getMyProfile, updateProfile, addRole, setAccountVisibility, deleteMyAccount, verifyAndSignOutOtherSessions } from "@/lib/marketplace.functions";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  User, Mail, Crown, KeyRound, Wallet, ShieldCheck, BadgeCheck, Settings2, Lock, Images, ExternalLink,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { PortfolioManager } from "@/components/profile/portfolio-manager";
import { FreelancerLevelCard } from "@/components/freelancers/freelancer-level-card";
import { VerificationModal } from "@/components/profile/verification-modal";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

const CURRENCIES = ["USD", "EGP", "AED", "SAR", "KES", "NGN"];

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{"title": "Account settings — Trine"}, {"name": "description", "content": "Manage your Trine profile, preferences, security and verification."}, {"property": "og:title", "content": "Account settings — Trine"}, {"property": "og:description", "content": "Manage your Trine profile, preferences, security and verification."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: () => <ProfilePage mode="profile" />,
});

type TabKey =
  | "profile" | "portfolio" | "notifications" | "membership" | "password"
  | "payment" | "security" | "trust" | "account";

const TABS: { key: TabKey; label: string; icon: any }[] = [
  { key: "profile", label: "Profile", icon: User },
  { key: "portfolio", label: "Portfolio & Photo", icon: Images },
  { key: "notifications", label: "Email & Notifications", icon: Mail },
  { key: "membership", label: "Membership", icon: Crown },
  { key: "password", label: "Password", icon: KeyRound },
  { key: "payment", label: "Payment & Financials", icon: Wallet },
  { key: "security", label: "Account Security", icon: ShieldCheck },
  { key: "trust", label: "Trust & Verification", icon: BadgeCheck },
  { key: "account", label: "Account", icon: Settings2 },
];

export function ProfilePage({ mode = "profile" }: { mode?: "profile" | "settings" }) {
  const ui = useUi();
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const meFn = useServerFn(getMyProfile);
  const saveFn = useServerFn(updateProfile);
  const roleFn = useServerFn(addRole);
  const visibilityFn = useServerFn(setAccountVisibility);
  const deleteFn = useServerFn(deleteMyAccount);
  const signOutOthersFn = useServerFn(verifyAndSignOutOtherSessions);
  const navigate = useNavigate();
  const {
    data: me,
    isLoading: isProfileLoading,
    isError: isProfileError,
    error: profileError,
    refetch: refetchProfile,
  } = useQuery({ queryKey: ["me"], queryFn: () => meFn() });

  const [tab, setTab] = useState<TabKey>(mode === "settings" ? "notifications" : "profile");
  const [form, setForm] = useState<any>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newAccountPassword, setNewAccountPassword] = useState("");
  const [confirmAccountPassword, setConfirmAccountPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [securityCode, setSecurityCode] = useState("");
  const [securityPurpose, setSecurityPurpose] = useState<"sessions" | "delete" | null>(null);
  const [securityCodeSent, setSecurityCodeSent] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState({
    new_messages: true,
    proposal_updates: true,
    milestone_events: true,
    wallet_activity: true,
    product_updates: true,
  });
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsSaving, setNotificationsSaving] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      setNotificationsLoading(true);
      try {
        const { data, error } = await (supabase as any)
          .from("notification_preferences")
          .select("new_messages, proposal_updates, milestone_events, wallet_activity, product_updates")
          .eq("user_id", user.id)
          .maybeSingle();
        if (error) throw error;
        if (!cancelled && data) setNotificationPreferences({
          new_messages: data.new_messages,
          proposal_updates: data.proposal_updates,
          milestone_events: data.milestone_events,
          wallet_activity: data.wallet_activity,
          product_updates: data.product_updates,
        });
      } catch (error: any) {
        if (!cancelled) toast.error(error?.message ?? ui("Could not load notification preferences."));
      } finally {
        if (!cancelled) setNotificationsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    if (me && !form) {
      const [first = "", ...rest] = (me.profile?.display_name ?? "").split(" ");
      setForm({
        first_name: first,
        last_name: rest.join(" "),
        headline: me.profile?.headline ?? "",
        gender: me.profile?.gender ?? "",
        cover_url: me.profile?.cover_url ?? "",
        address: "", city: "", zip: "", state: "",
        country: me.profile?.country ?? "",
        company_name: me.profile?.company_name ?? "",
        company_website: me.profile?.company_website ?? "",
        company_size: me.profile?.company_size ?? "",
        company_description: me.profile?.company_description ?? "",
        timezone: "Africa/Cairo",
        language: me.profile?.language ?? "en",
        bio: me.freelancer?.bio ?? "",
        skills: (me.freelancer?.skills ?? []).join(", "),
        hourly_rate: me.freelancer?.hourly_rate ?? "",
        hourly_rate_currency: me.freelancer?.hourly_rate_currency ?? "USD",
        portfolio_urls: (me.freelancer?.portfolio_urls ?? []).join("\n"),
        years_experience: me.freelancer?.years_experience ?? "",
        languages: (me.freelancer?.languages ?? []).join(", "),
      });
    }
  }, [me, form]);

  const isFreelancer = me?.roles?.includes("freelancer");
  const isClient = me?.roles?.includes("client");
  const idVerified = !!(me?.profile as any)?.id_verified;
  const trust = (me?.profile as any)?.trust_score ?? 50;
  const accountHidden = !!(me?.profile as any)?.account_hidden;
  const activeRole = (user as any)?.user_metadata?.active_role ?? (isFreelancer && !isClient ? "freelancer" : "client");

  const mut = useMutation({
    mutationFn: async () => saveFn({ data: {
      display_name: [form.first_name, form.last_name].filter(Boolean).join(" ") || form.first_name || ui("User"),
      headline: form.headline || null,
      gender: form.gender || null,
      cover_url: form.cover_url || null,
      country: idVerified ? (form.country || null) : (me?.profile?.country ?? null),
      company_name: form.company_name || null,
      company_website: form.company_website || null,
      company_size: form.company_size || null,
      company_description: form.company_description || null,
      language: form.language,
      bio: form.bio || null,
      skills: form.skills ? form.skills.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
      hourly_rate: form.hourly_rate ? Number(form.hourly_rate) : null,
      hourly_rate_currency: form.hourly_rate_currency,
      portfolio_urls: form.portfolio_urls ? form.portfolio_urls.split("\n").map((s: string) => s.trim()).filter(Boolean) : [],
      years_experience: form.years_experience ? Number(form.years_experience) : null,
      languages: form.languages ? form.languages.split(",").map((s: string) => s.trim()).filter(Boolean) : [],
    } }),
    onSuccess: () => { toast.success(t("profile.saved") ?? ui("Saved")); qc.invalidateQueries({ queryKey: ["me"] }); },
    onError: (e: any) => toast.error(e?.message ?? ui("Error")),
  });

  if (isProfileLoading || (!form && !isProfileError)) {
    return <div className="mx-auto max-w-6xl px-4 py-10 text-muted-foreground">{ui("Loading…")}</div>;
  }

  if (isProfileError) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card className="space-y-4 p-6">
          <div>
            <h1 className="font-display text-xl font-semibold">{ui("Your profile could not be loaded")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {profileError instanceof Error ? profileError.message : ui("Please try again.")}
            </p>
          </div>
          <Button onClick={() => refetchProfile()}>{ui("Try again")}</Button>
        </Card>
      </div>
    );
  }

  if (!form) {
    return <div className="mx-auto max-w-6xl px-4 py-10 text-muted-foreground">{ui("Your profile is not available yet.")}</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-display text-2xl font-bold sm:text-3xl">{mode === "profile" ? ui("Profile") : ui("Settings")}</h1><p className="mt-1 text-sm text-muted-foreground">{mode === "profile" ? ui("Manage your public profile and portfolio.") : ui("Manage your account preferences, security, payments, and verification.")}</p></div><Button asChild variant="outline" size="sm"><Link to={mode === "profile" ? "/settings" : "/profile"}>{mode === "profile" ? ui("Settings") : ui("Back to profile")}</Link></Button></div>
      </div>

      {mode === "profile" && isFreelancer && me?.freelancer && (
        <FreelancerLevelCard
          completedContracts={Number(me.freelancer.completed_contracts ?? 0)}
          ratingAverage={Number(me.freelancer.rating_avg ?? me.profile?.rating_avg ?? 0)}
          reviewCount={Number(me.freelancer.rating_count ?? me.profile?.rating_count ?? 0)}
          trustScore={Number(me.profile?.trust_score ?? 0)}
          idVerified={idVerified}
          createdAt={me.freelancer.created_at}
        />
      )}

      <div className="grid min-w-0 gap-4 md:grid-cols-[220px_minmax(0,1fr)] md:gap-6">
        {/* Vertical tab menu */}
        <nav className="min-w-0 md:sticky md:top-20 md:self-start">
          <Card className="p-2">
            <ul className="grid grid-flow-col auto-cols-max gap-1 overflow-x-auto pb-1 md:flex md:flex-col md:overflow-visible md:pb-0">
              {TABS.filter((tt) => mode === "profile" ? tt.key === "profile" || tt.key === "portfolio" : tt.key !== "profile" && tt.key !== "portfolio").map((tt) => {
                const active = tab === tt.key;
                return (
                  <li key={tt.key}>
                    <button
                      onClick={() => setTab(tt.key)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-10 w-max items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm md:w-full
                        ${active ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"}`}
                    >
                      <tt.icon className="h-4 w-4" />
                      {ui(tt.label)}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          <div className="mt-3 flex flex-wrap gap-2 md:mt-4">
            <div className="flex flex-wrap gap-2">
              {!isFreelancer && <Button variant="outline" size="sm" onClick={async () => { await roleFn({ data: { role: "freelancer" } }); qc.invalidateQueries({ queryKey: ["me"] }); }}>{t("profile.becomeFreelancer")}</Button>}
              {!isClient && <Button variant="outline" size="sm" onClick={async () => { await roleFn({ data: { role: "client" } }); qc.invalidateQueries({ queryKey: ["me"] }); }}>{t("profile.becomeClient")}</Button>}
            </div>
          </div>
        </nav>

        {/* Right panel */}
        <div>
          {tab === "profile" && (
            <Card className="min-w-0 space-y-5 p-4 sm:p-6">
              <div>
                <h2 className="font-display text-xl font-semibold">{ui("Profile")}</h2>
                <p className="text-sm text-muted-foreground">{ui("Your public identity on Trine.")}</p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label={ui("First name")}><Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></Field>
                <Field label={ui("Last name")}><Input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></Field>
              </div>
              <Field label={ui("Headline")}><Input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder={ui("e.g. Senior brand designer")} /></Field>
              <Field label={ui("Gender")}>
                <Select value={form.gender || ""} onValueChange={(value) => setForm({ ...form, gender: value })}>
                  <SelectTrigger><SelectValue placeholder={ui("Select gender")} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">{ui("Male")}</SelectItem>
                    <SelectItem value="female">{ui("Female")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={ui("Profile cover image")}>
                <Input type="file" accept="image/jpeg,image/png,image/webp" disabled={coverUploading} onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file || !me?.profile?.id) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
                    toast.error(ui("Choose a JPG, PNG, or WebP image under 5 MB."));
                    e.target.value = "";
                    return;
                  }
                  setCoverUploading(true);
                  try {
                    const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
                    const path = `${me.profile.id}/${crypto.randomUUID()}.${ext}`;
                    const { error } = await supabase.storage.from("profile-covers").upload(path, file, { contentType: file.type, upsert: true });
                    if (error) throw new Error(error.message);
                    const { data } = supabase.storage.from("profile-covers").getPublicUrl(path);
                    setForm((current: any) => ({ ...current, cover_url: data.publicUrl }));
                    toast.success(ui("Cover image uploaded. Save changes to publish it."));
                  } catch (error: any) {
                    toast.error(error?.message ?? ui("Could not upload cover image."));
                  } finally {
                    setCoverUploading(false);
                    e.target.value = "";
                  }
                }} />
                <p className="mt-1 text-xs text-muted-foreground">{coverUploading ? ui("Uploading…") : ui("JPG, PNG, or WebP · maximum 5 MB")}</p>
              </Field>
              {form.cover_url && <img src={form.cover_url} alt={ui("Profile cover preview")} className="h-28 w-full rounded-xl border border-border/60 object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />}

              <div className="pt-2">
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-primary">{ui("Address")}</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label={ui("Street address")}><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
                  <Field label={ui("City")}><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
                  <Field label={ui("ZIP / Postal code")}><Input value={form.zip} onChange={(e) => setForm({ ...form, zip: e.target.value })} /></Field>
                  <Field label={ui("State / Governorate")}><Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></Field>
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <Label>{ui("Country")}</Label>
                      {!idVerified && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                          <Lock className="h-3 w-3" />  {ui("Verify ID to unlock")} </span>
                      )}
                    </div>
                    <Input
                      className="mt-1.5"
                      value={form.country}
                      disabled={!idVerified}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {isClient && activeRole === "client" && (
                <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
                  <div><h3 className="text-sm font-semibold">{ui("Company details")}</h3><p className="mt-1 text-xs text-muted-foreground">{ui("Share information about the company you hire for.")}</p></div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label={ui("Company name")}><Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} maxLength={120} /></Field>
                    <Field label={ui("Company website")}><Input type="url" placeholder="https://example.com" value={form.company_website} onChange={(e) => setForm({ ...form, company_website: e.target.value })} maxLength={500} /></Field>
                    <Field label={ui("Company size")}>
                      <Select value={form.company_size || "not-shared"} onValueChange={(v) => setForm({ ...form, company_size: v === "not-shared" ? "" : v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                          <SelectItem value="not-shared">{ui("Prefer not to say")}</SelectItem>
                          <SelectItem value="1-10">1–10</SelectItem><SelectItem value="11-50">11–50</SelectItem><SelectItem value="51-200">51–200</SelectItem><SelectItem value="201-500">201–500</SelectItem><SelectItem value="501-1000">501–1,000</SelectItem><SelectItem value="1000+">1,000+</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <div className="sm:col-span-2"><Field label={ui("Company description")}><Textarea rows={3} maxLength={1000} value={form.company_description} onChange={(e) => setForm({ ...form, company_description: e.target.value })} /></Field></div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label={ui("Time zone")}>
                  <Select value={form.timezone} onValueChange={(v) => setForm({ ...form, timezone: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["Africa/Cairo","Africa/Nairobi","Asia/Dubai","Asia/Riyadh","Europe/London","Europe/Berlin","America/New_York"].map((z) =>
                        <SelectItem key={z} value={z}>{z}</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={ui("Language")}>
                  <Select value={form.language} onValueChange={(v) => setForm({ ...form, language: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="en">{ui("English")}</SelectItem><SelectItem value="ar">العربية</SelectItem></SelectContent>
                  </Select>
                </Field>
              </div>

              {isFreelancer && (
                <div className="border-t border-border/60 pt-5">
                  <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">{ui("Freelancer profile")}</h3>
                  <div className="space-y-3">
                    <Field label={ui("Bio")}><Textarea rows={4} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></Field>
                    <Field label={ui("Skills (comma separated)")}><Input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} /></Field>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2"><Field label={ui("Hourly rate")}><Input type="number" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })} /></Field></div>
                      <Field label={ui("Currency")}>
                        <Select value={form.hourly_rate_currency} onValueChange={(v) => setForm({ ...form, hourly_rate_currency: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                        </Select>
                      </Field>
                    </div>
                    <Field label={ui("Portfolio URLs (one per line)")}><Textarea rows={3} value={form.portfolio_urls} onChange={(e) => setForm({ ...form, portfolio_urls: e.target.value })} /></Field>
                  </div>
                </div>
              )}

              <Button className="w-full shadow-soft sm:w-auto" disabled={mut.isPending} onClick={() => mut.mutate()}>
                {mut.isPending ? ui("Saving…") : ui("Save changes")}
              </Button>
            </Card>
          )}

          {tab === "portfolio" && (
            <div className="space-y-6">
              {isFreelancer ? (
                <>
                  <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <div className="font-semibold">{ui("Your public profile")}</div>
                      <p className="text-sm text-muted-foreground">{ui("This is what clients see when they view your profile.")}</p>
                    </div>
                    {me?.profile?.id && (
                      <Button asChild variant="outline" className="gap-2">
                        <Link to="/freelancers/$id" params={{ id: me.profile.id }}>
                           {ui("View public profile")} <ExternalLink className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                  </Card>
                  <PortfolioManager avatarUrl={me?.profile?.avatar_url ?? null} />
                </>
              ) : (
                <Card className="p-8 text-center text-sm text-muted-foreground">
                   {ui("Add the freelancer role to build a portfolio.")} </Card>
              )}
            </div>
          )}

          {tab === "notifications" && (
            <SectionCard title={ui("Email & Notifications")} desc={ui("Choose what Trine emails you about.")}>
              {([
                ["new_messages", ui("New messages from clients or freelancers")],
                ["proposal_updates", ui("Proposal status updates")],
                ["milestone_events", ui("Contract milestone events")],
                ["wallet_activity", ui("Withdrawal & wallet activity")],
                ["product_updates", ui("Product updates and tips")],
              ] as const).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between border-t border-border/60 py-3 first:border-t-0 first:pt-0">
                  <span className="text-sm">{label}</span>
                  <Switch
                    checked={notificationPreferences[key]}
                    disabled={notificationsLoading || notificationsSaving}
                    onCheckedChange={(checked) => setNotificationPreferences((current) => ({ ...current, [key]: checked }))}
                  />
                </div>
              ))}
              <Button className="mt-4" disabled={notificationsLoading || notificationsSaving} onClick={async () => {
                if (!user?.id) return;
                setNotificationsSaving(true);
                try {
                  const { error } = await (supabase as any).from("notification_preferences").upsert({
                    user_id: user.id,
                    ...notificationPreferences,
                    updated_at: new Date().toISOString(),
                  }, { onConflict: "user_id" });
                  if (error) throw error;
                  toast.success(ui("Notification preferences saved."));
                } catch (error: any) {
                  toast.error(error?.message ?? ui("Could not save notification preferences."));
                } finally {
                  setNotificationsSaving(false);
                }
              }}>{notificationsSaving ? ui("Saving…") : ui("Save preferences")}</Button>
              {notificationsLoading && <p className="text-xs text-muted-foreground">{ui("Loading…")}</p>}
            </SectionCard>
          )}

          {tab === "membership" && (
            <SectionCard title={ui("Membership")} desc={ui("Your Trine plan and benefits.")}>
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-5">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-primary" />
                  <span className="font-display text-lg font-semibold">{ui("Free plan")}</span>
                  <Badge variant="secondary">{ui("Current")}</Badge>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                   {ui("Clients pay a 5% platform fee; freelancers pay 0% platform commission on released milestones.")} </p>
                <Button className="mt-4" disabled>{ui("Upgrade coming soon")}</Button>
              </div>
            </SectionCard>
          )}

          {tab === "password" && (
            <SectionCard title={ui("Password")} desc={ui("Update the password used to sign in.")}>
              <Field label={ui("Current password")}><Input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></Field>
              <Field label={ui("New password")}><Input type="password" autoComplete="new-password" minLength={8} value={newAccountPassword} onChange={(e) => setNewAccountPassword(e.target.value)} /></Field>
              <Field label={ui("Confirm new password")}><Input type="password" autoComplete="new-password" minLength={8} value={confirmAccountPassword} onChange={(e) => setConfirmAccountPassword(e.target.value)} /></Field>
              <Button className="mt-2 w-full sm:w-auto" disabled={passwordBusy || !currentPassword || !newAccountPassword || !confirmAccountPassword} onClick={async () => {
                if (newAccountPassword.length < 8) { toast.error(ui("Password must be at least 8 characters.")); return; }
                if (newAccountPassword !== confirmAccountPassword) { toast.error(ui("Passwords do not match.")); return; }
                setPasswordBusy(true);
                try { const { error } = await supabase.auth.updateUser({ password: newAccountPassword, current_password: currentPassword }); if (error) throw error; setCurrentPassword(""); setNewAccountPassword(""); setConfirmAccountPassword(""); toast.success(ui("Password updated successfully.")); }
                catch (error: any) { toast.error(error?.message ?? ui("Could not update password.")); }
                finally { setPasswordBusy(false); }
              }}>{passwordBusy ? ui("Saving…") : ui("Change password")}</Button>
              <p className="text-xs text-muted-foreground">{ui("Forgot your current password? Sign out and use the Forgot password link on the sign-in page.")}</p>
            </SectionCard>
          )}

          {tab === "payment" && (
            <SectionCard title={ui("Payment & Financials")} desc={ui("Add funds, withdraw earnings, and review your history.")}>
              <div className="grid gap-3 sm:grid-cols-3">
                <PayoutTile label={ui("Add funds")} desc={ui("Deposit to your Trine wallet")} href="/wallet" />
                <PayoutTile label={ui("Withdraw funds")} desc={ui("Send your balance to a payout method")} href="/wallet" />
                <PayoutTile label={ui("Transaction history")} desc={ui("Every credit and debit")} href="/wallet" />
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                 {ui("Payments are currently processed manually via mobile wallet. Automated payouts are coming soon.")} </p>
            </SectionCard>
          )}

          {tab === "security" && (
            <SectionCard title={ui("Account Security")} desc={ui("Extra layers to protect your account.")}>
              <Row label={ui("Two-factor authentication")} hint={ui("Require a code when signing in")} action={<Switch disabled />} />
              <Row label={ui("Active sessions")} hint={ui("Sign out of other devices after confirming your email")} action={<Button variant="outline" size="sm" disabled={securityBusy} onClick={() => { setSecurityPurpose("sessions"); setSecurityCodeSent(false); setSecurityCode(""); }}>{ui("Sign out others")}</Button>} />
              {securityPurpose === "sessions" && (
                <div className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-4">
                  <p className="text-sm text-muted-foreground">{ui("We will send a one-time code to your account email. Enter it to sign out every other device while keeping this device signed in.")}</p>
                  {!securityCodeSent ? <Button size="sm" disabled={securityBusy} onClick={async () => {
                    setSecurityBusy(true);
                    try {
                      const { data: authData, error: authError } = await supabase.auth.getUser();
                      if (authError || !authData.user?.email) throw authError ?? new Error(ui("Your account email could not be found."));
                      const { error } = await supabase.auth.signInWithOtp({ email: authData.user.email, options: { shouldCreateUser: false } });
                      if (error) throw error;
                      setSecurityCodeSent(true);
                      toast.success(ui("Verification code sent to your email."));
                    } catch (error: any) { toast.error(error?.message ?? ui("Could not send the verification code.")); }
                    finally { setSecurityBusy(false); }
                  }}>{ui("Send email code")}</Button> : (
                    <div className="flex flex-wrap gap-2">
                      <Input value={securityCode} onChange={(e) => setSecurityCode(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" placeholder={ui("Email verification code")} className="max-w-52" />
                      <Button size="sm" disabled={securityBusy || securityCode.length < 6} onClick={async () => {
                        setSecurityBusy(true);
                        try {
                          const { data: authData, error: authError } = await supabase.auth.getUser();
                          if (authError || !authData.user?.email) throw authError ?? new Error(ui("Your account email could not be found."));
                          await signOutOthersFn({ data: { email: authData.user.email, token: securityCode } });
                          setSecurityPurpose(null); setSecurityCode(""); setSecurityCodeSent(false);
                          toast.success(ui("Other devices have been signed out."));
                        } catch (error: any) { toast.error(error?.message ?? ui("Could not verify the code.")); }
                        finally { setSecurityBusy(false); }
                      }}>{ui("Verify and sign out others")}</Button>
                    </div>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => { setSecurityPurpose(null); setSecurityCode(""); setSecurityCodeSent(false); }}>{ui("Cancel")}</Button>
                </div>
              )}
              <Row label={ui("Login alerts")} hint={ui("Email me on new device login")} action={<Switch defaultChecked />} />
            </SectionCard>
          )}

          {tab === "trust" && (
            <SectionCard title={ui("Trust & Verification")} desc={ui("Your Trine trust score and identity status.")}>
              <div className="rounded-lg border border-border/60 bg-sand/40 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">{ui("Trust score")}</div>
                    <div className="mt-1 font-display text-4xl font-bold text-primary tabular-nums">{trust}<span className="text-lg text-muted-foreground">/100</span></div>
                  </div>
                  <BadgeCheck className={`h-10 w-10 ${idVerified ? "text-primary" : "text-muted-foreground/60"}`} />
                </div>
                <Progress value={trust} className="mt-4 h-2" />
                <div className="mt-4 grid gap-2 text-sm">
                  <TrustRow ok={!!me?.profile?.display_name} label={ui("Display name set")} />
                  <TrustRow ok={idVerified} label={ui("Government ID verified (+10 trust, unlocks country editing)")} />
                  <TrustRow ok={(me?.freelancer?.skills?.length ?? 0) > 0} label={ui("Skills listed")} />
                  <TrustRow ok={trust >= 70} label={ui("Reached trust 70+ (reduced deposit terms)")} />
                </div>
                <VerificationModal verified={idVerified} status={(me?.profile as any)?.verification} />
                <p className="mt-3 text-xs text-muted-foreground">
                   {ui("Trust score rises with completed milestones (+5), ID verification (+10). It drops when disputes go against you.")} </p>
              </div>
            </SectionCard>
          )}

          {tab === "account" && (
            <SectionCard title={ui("Account")} desc={ui("Manage your Trine account.")}>
              <Row label={ui("Cookie Settings")} hint={ui("Review or change the optional cookies and similar technologies you allow TRINE to use.")} action={<Button variant="outline" size="sm" onClick={() => window.dispatchEvent(new Event("trine:open-cookie-settings"))}>{ui("Manage")}</Button>} />
              <Row label={ui("Download my data")} hint={ui("Export a copy of your account data")} action={<Button variant="outline" size="sm" disabled>{ui("Request export")}</Button>} />
              <Row label={ui("Hide account")} hint={ui("Temporarily hide your profile and services from discovery. You can make them visible again at any time.")} action={<Switch checked={accountHidden} disabled={visibilityBusy} onCheckedChange={async (hidden) => {
                setVisibilityBusy(true);
                try { await visibilityFn({ data: { hidden } }); await qc.invalidateQueries({ queryKey: ["me"] }); toast.success(hidden ? ui("Your account is now hidden.") : ui("Your account is visible again.")); }
                catch (error: any) { toast.error(error?.message ?? ui("Could not update account visibility.")); }
                finally { setVisibilityBusy(false); }
              }} />} />
              <Row label={ui("Delete account")} hint={ui("Permanently delete your account after email verification and financial checks.")} action={<Button variant="destructive" size="sm" onClick={() => { setSecurityPurpose("delete"); setSecurityCodeSent(false); setSecurityCode(""); }}>{ui("Delete")}</Button>} />
              {securityPurpose === "delete" && (
                <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                  <p className="text-sm text-muted-foreground">{ui("Deleting your account is permanent. Withdraw all available wallet funds, wait for pending withdrawals or top-ups to finish, and complete or resolve every active or disputed project. Any escrow balance must be released or refunded first. Trine will keep required financial records in a restricted archive.")}</p>
                  {!securityCodeSent ? <Button variant="destructive" size="sm" disabled={securityBusy} onClick={async () => {
                    setSecurityBusy(true);
                    try {
                      const { data: authData, error: authError } = await supabase.auth.getUser();
                      if (authError || !authData.user?.email) throw authError ?? new Error(ui("Your account email could not be found."));
                      const { error } = await supabase.auth.signInWithOtp({ email: authData.user.email, options: { shouldCreateUser: false } });
                      if (error) throw error;
                      setSecurityCodeSent(true);
                      toast.success(ui("Verification code sent to your email."));
                    } catch (error: any) { toast.error(error?.message ?? ui("Could not send the verification code.")); }
                    finally { setSecurityBusy(false); }
                  }}>{ui("Send deletion code")}</Button> : (
                    <div className="flex flex-wrap gap-2">
                      <Input value={securityCode} onChange={(e) => setSecurityCode(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" placeholder={ui("Email verification code")} className="max-w-52" />
                      <Button variant="destructive" size="sm" disabled={securityBusy || securityCode.length < 6} onClick={async () => {
                        setSecurityBusy(true);
                        try {
                          const { data: authData, error: authError } = await supabase.auth.getUser();
                          if (authError || !authData.user?.email) throw authError ?? new Error(ui("Your account email could not be found."));
                          await deleteFn({ data: { email: authData.user.email, token: securityCode } });
                          await supabase.auth.signOut({ scope: "local" });
                          qc.clear();
                          toast.success(ui("Your account has been deleted."));
                          navigate({ to: "/auth", replace: true });
                        } catch (error: any) { toast.error(error?.message ?? ui("Could not delete your account.")); }
                        finally { setSecurityBusy(false); }
                      }}>{ui("Verify and delete account")}</Button>
                    </div>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => { setSecurityPurpose(null); setSecurityCode(""); setSecurityCodeSent(false); }}>{ui("Cancel")}</Button>
                </div>
              )}
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const ui = useUi();
  return (
    <div>
      <Label>{label}</Label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function SectionCard({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  const ui = useUi();
  return (
    <Card className="space-y-4 p-6">
      <div>
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
      </div>
      <div className="space-y-3">{children}</div>
    </Card>
  );
}

function Row({ label, hint, action }: { label: string; hint?: string; action: React.ReactNode }) {
  const ui = useUi();
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border/60 py-3 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function TrustRow({ ok, label }: { ok: boolean; label: string }) {
  const ui = useUi();
  return (
    <div className="flex items-center gap-2">
      <BadgeCheck className={`h-4 w-4 ${ok ? "text-primary" : "text-muted-foreground/50"}`} />
      <span className={ok ? "text-foreground" : "text-muted-foreground"}>{label}</span>
    </div>
  );
}

function PayoutTile({ label, desc, href }: { label: string; desc: string; href: string }) {
  const ui = useUi();
  return (
    <a href={href} className="block rounded-2xl border border-border/60 bg-card/80 p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-accent/50 hover:shadow-soft">
      <div className="font-semibold text-foreground">{label}</div>
      <div className="mt-1 text-xs text-muted-foreground">{desc}</div>
    </a>
  );
}
