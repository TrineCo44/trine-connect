import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "@/i18n/use-translation";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";

const searchSchema = z.object({ mode: z.enum(["signin", "signup", "forgot", "reset"]).optional() });
const TURNSTILE_SITE_KEY = "0x4AAAAAAGmjjoyqogivY1CU";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        "expired-callback"?: () => void;
        "error-callback"?: () => void;
        theme?: "auto" | "light" | "dark";
      }) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Sign in or create an account — Trine" },
    { name: "description", content: "Access your Trine account to hire, freelance and manage secure payments." },
    { property: "og:title", content: "Sign in or create an account — Trine" },
    { property: "og:description", content: "Access your Trine account to hire, freelance and manage secure payments." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: searchSchema,
  beforeLoad: async ({ search }) => {
    if (search.mode === "reset" || typeof window === "undefined" || window.location.hash.includes("type=recovery")) return;
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) throw redirect({ to: "/dashboard" });
  },
  component: AuthPage,
});

type AuthMode = "signin" | "signup" | "forgot" | "reset";

function AuthPage() {
  const { t } = useTranslation();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [age, setAge] = useState("");
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaContainerRef = useRef<HTMLDivElement>(null);
  const captchaWidgetIdRef = useRef<string | null>(null);
  const [notice, setNotice] = useState<null | { kind: "unconfirmed" | "check-email" | "signup-sent" | "google" | "error"; text: string }>(null);

  const captchaVisible = mode === "signin" || mode === "signup" || mode === "forgot";

  useEffect(() => {
    if (!captchaVisible || !captchaContainerRef.current) return;
    let cancelled = false;

    const renderTurnstile = () => {
      if (cancelled || !captchaContainerRef.current || !window.turnstile) return;
      if (captchaWidgetIdRef.current) window.turnstile.remove(captchaWidgetIdRef.current);
      captchaWidgetIdRef.current = window.turnstile.render(captchaContainerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "auto",
        callback: (token) => setCaptchaToken(token),
        "expired-callback": () => setCaptchaToken(""),
        "error-callback": () => setCaptchaToken(""),
      });
    };

    if (window.turnstile) {
      renderTurnstile();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com/turnstile"]');
      const script = existingScript ?? document.createElement("script");
      if (!existingScript) {
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderTurnstile);
    }

    return () => {
      cancelled = true;
      setCaptchaToken("");
      if (captchaWidgetIdRef.current && window.turnstile) {
        window.turnstile.remove(captchaWidgetIdRef.current);
        captchaWidgetIdRef.current = null;
      }
    };
  }, [captchaVisible]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setNotice(null);
        setMode("reset");
      }
    });
    if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) setMode("reset");
    return () => data.subscription.unsubscribe();
  }, []);

  async function handleResend() {
    if (!email) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: window.location.origin } });
      if (error) throw error;
      setNotice({ kind: "check-email", text: t("auth.resendSent") });
      toast.success(t("auth.resendSent"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("auth.errorGeneric"));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
      if (result.error) throw new Error(result.error.message ?? "Google sign-in failed");
      if (result.redirected) return;
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("auth.errorGeneric"));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode !== "reset" && !captchaToken) {
      toast.error("Please complete the Cloudflare security check first.");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin, captchaToken });
        if (error) throw error;
        setNotice({ kind: "check-email", text: t("auth.resetEmailSent") });
        toast.success(t("auth.resetEmailSent"));
      } else if (mode === "reset") {
        if (newPassword.length < 8) throw new Error(t("auth.passwordTooShort"));
        if (newPassword !== confirmPassword) throw new Error(t("auth.passwordsDoNotMatch"));
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
        setNewPassword("");
        setConfirmPassword("");
        setPassword("");
        setMode("signin");
        setNotice({ kind: "check-email", text: t("auth.passwordUpdated") });
        window.history.replaceState({}, document.title, "/auth");
        toast.success(t("auth.passwordUpdated"));
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, captchaToken, data: { first_name: firstName.trim(), last_name: lastName.trim(), display_name: `${firstName.trim()} ${lastName.trim()}`.trim(), age: Number(age), country: country.trim(), state_region: region.trim(), phone_number: phoneNumber.trim() } },
        });
        if (error) throw error;
        setNotice({ kind: "signup-sent", text: t("auth.checkEmail") });
        toast.success(t("auth.checkEmail"));
        setMode("signin");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
        if (error) throw error;
        navigate({ to: "/dashboard" });
      }
    } catch (e) {
      const raw = e instanceof Error ? e.message : "";
      const lower = raw.toLowerCase();
      if (lower.includes("not confirmed") || lower.includes("email not verified")) {
        setNotice({ kind: "unconfirmed", text: t("auth.notConfirmed") });
      } else if (lower.includes("invalid login credentials")) {
        setNotice({ kind: "google", text: t("auth.invalidCredentials") });
      } else {
        setNotice({ kind: "error", text: raw || t("auth.errorGeneric") });
      }
      toast.error(raw || t("auth.errorGeneric"));
    } finally {
      if (captchaWidgetIdRef.current && window.turnstile) window.turnstile.reset(captchaWidgetIdRef.current);
      setCaptchaToken("");
      setBusy(false);
    }
  }

  const title = mode === "signin" ? t("auth.signInTitle") : mode === "signup" ? t("auth.signUpTitle") : mode === "forgot" ? t("auth.forgotTitle") : t("auth.resetTitle");
  const submitLabel = mode === "signin" ? t("auth.signInCta") : mode === "signup" ? t("auth.signUpCta") : mode === "forgot" ? t("auth.sendResetLink") : t("auth.saveNewPassword");

  return (
    <div className="min-h-screen w-full bg-background">
      <div className="relative z-10">
        <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-4xl items-center px-4 py-8 sm:py-12">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full">
            <Card className="grid overflow-hidden p-0 shadow-soft sm:grid-cols-2">
              <div className="min-w-0 p-5 sm:p-8">
                <div className="mb-6 text-center">
                  <h1 className="font-display text-3xl font-bold">{t("auth.title")}</h1>
                  <p className="mt-1 text-sm text-muted-foreground">{title}</p>
                </div>

                {(mode === "signin" || mode === "signup") && <>
                  <Button type="button" variant="outline" onClick={handleGoogle} disabled={busy} className="w-full">
                    <svg className="me-2 h-4 w-4" viewBox="0 0 24 24"><path fill="var(--google-blue)" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"/><path fill="var(--google-green)" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A10.98 10.98 0 0 0 12 23Z"/><path fill="var(--google-yellow)" d="M5.84 14.1a6.62 6.62 0 0 1 0-4.2V7.06H2.18a11.02 11.02 0 0 0 0 9.88l3.66-2.84Z"/><path fill="var(--google-red)" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"/></svg>
                    {t("auth.google")}
                  </Button>
                  <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                    <div className="h-px flex-1 bg-border" /> {t("auth.or")} <div className="h-px flex-1 bg-border" />
                  </div>
                </>}

                {notice && (
                  <div role="status" aria-live="polite" className={`mb-4 rounded-lg border p-3 text-sm ${notice.kind === "error" || notice.kind === "google" ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-primary/40 bg-primary/10 text-foreground"}`}>
                    <p>{notice.text}</p>
                    {(notice.kind === "unconfirmed" || notice.kind === "signup-sent") && <button type="button" onClick={handleResend} disabled={busy} className="mt-2 font-semibold underline underline-offset-4 disabled:opacity-50">{notice.kind === "signup-sent" ? t("auth.resendAfterSignup") : t("auth.resendConfirmation")}</button>}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === "signup" && <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div><Label htmlFor="first-name">{t("auth.firstName")}</Label><Input id="first-name" name="given-name" autoComplete="given-name" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="mt-1.5" /></div>
                      <div><Label htmlFor="last-name">{t("auth.lastName")}</Label><Input id="last-name" name="family-name" autoComplete="family-name" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="mt-1.5" /></div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div><Label htmlFor="age">{t("auth.age")}</Label><Input id="age" name="age" type="number" inputMode="numeric" min="13" max="120" required value={age} onChange={(e) => setAge(e.target.value)} className="mt-1.5" /></div>
                      <div><Label htmlFor="phone-number">{t("auth.phoneNumber")}</Label><Input id="phone-number" name="tel" type="tel" autoComplete="tel" required value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} className="mt-1.5" /></div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div><Label htmlFor="country">{t("auth.country")}</Label><Input id="country" name="country-name" autoComplete="country-name" required value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1.5" /></div>
                      <div><Label htmlFor="state-region">{t("auth.stateRegion")}</Label><Input id="state-region" name="address-level1" autoComplete="address-level1" required value={region} onChange={(e) => setRegion(e.target.value)} className="mt-1.5" /></div>
                    </div>
                  </>}
                  {(mode === "signin" || mode === "signup" || mode === "forgot") && <div><Label htmlFor="email">{t("auth.email")}</Label><Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5" /></div>}
                  {(mode === "signin" || mode === "signup") && <div><Label htmlFor="password">{t("auth.password")}</Label><div className="relative mt-1.5"><Input id="password" type={showPassword ? "text" : "password"} autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="pe-11" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground hover:text-foreground"><span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>{showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}</button></div></div>}
                  {mode === "reset" && <>
                    <div><Label htmlFor="new-password">{t("auth.newPassword")}</Label><div className="relative mt-1.5"><Input id="new-password" type={showNewPassword ? "text" : "password"} autoComplete="new-password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="pe-11" /><button type="button" onClick={() => setShowNewPassword((visible) => !visible)} aria-label={showNewPassword ? "Hide password" : "Show password"} aria-pressed={showNewPassword} className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground hover:text-foreground"><span className="sr-only">{showNewPassword ? "Hide password" : "Show password"}</span>{showNewPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}</button></div></div>
                    <div><Label htmlFor="confirm-password">{t("auth.confirmPassword")}</Label><div className="relative mt-1.5"><Input id="confirm-password" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="pe-11" /><button type="button" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Hide password" : "Show password"} aria-pressed={showConfirmPassword} className="absolute inset-y-0 end-0 flex items-center px-3 text-muted-foreground hover:text-foreground"><span className="sr-only">{showConfirmPassword ? "Hide password" : "Show password"}</span>{showConfirmPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}</button></div></div>
                  </>}
                  {captchaVisible && (
                    <div className="flex justify-center py-2">
                      <div ref={captchaContainerRef} aria-label="Cloudflare security verification" />
                    </div>
                  )}
                  <Button type="submit" disabled={busy || (captchaVisible && !captchaToken)} className="w-full shadow-soft">{busy ? t("auth.pleaseWait") : submitLabel}</Button>
                </form>

                {mode === "signin" && <button type="button" onClick={() => { setNotice(null); setMode("forgot"); }} className="mt-3 block w-full text-center text-sm font-medium text-primary hover:underline">{t("auth.forgotPassword")}</button>}
                {(mode === "signin" || mode === "signup") ? (
                  <button type="button" onClick={() => { setNotice(null); setMode(mode === "signin" ? "signup" : "signin"); }} className="mt-5 block w-full text-center text-sm text-muted-foreground hover:text-foreground">
                    {mode === "signin" ? t("auth.toggleToSignUp") : t("auth.toggleToSignIn")}
                  </button>
                ) : (
                  <button type="button" onClick={() => { setNotice(null); setMode("signin"); }} className="mt-5 block w-full text-center text-sm text-muted-foreground hover:text-foreground">{t("auth.backToSignIn")}</button>
                )}
              </div>
              <img src="https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80" alt="" className="hidden h-full min-h-[32rem] w-full object-cover sm:block" />
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
