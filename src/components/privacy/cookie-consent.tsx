import { useEffect, useState } from "react";
import { Cookie, Settings2, ShieldCheck } from "lucide-react";
import { useUi } from "@/i18n/ui";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  readTrineCookieConsent,
  saveTrineCookieConsent,
  type TrineCookieConsent,
} from "@/lib/cookie-consent";

type OptionalPreferences = Pick<TrineCookieConsent, "functional" | "analytics" | "marketing">;

const EMPTY_PREFERENCES: OptionalPreferences = {
  functional: false,
  analytics: false,
  marketing: false,
};

export function CookieConsent() {
  const ui = useUi();
  const [ready, setReady] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [preferences, setPreferences] = useState<OptionalPreferences>(EMPTY_PREFERENCES);

  useEffect(() => {
    const saved = readTrineCookieConsent();
    if (saved) setPreferences({
      functional: saved.functional,
      analytics: saved.analytics,
      marketing: saved.marketing,
    });
    setShowBanner(!saved);
    setReady(true);

    const openSettings = () => {
      const current = readTrineCookieConsent();
      if (current) setPreferences({
        functional: current.functional,
        analytics: current.analytics,
        marketing: current.marketing,
      });
      setSettingsOpen(true);
    };
    window.addEventListener("trine:open-cookie-settings", openSettings);
    return () => window.removeEventListener("trine:open-cookie-settings", openSettings);
  }, []);

  const save = (next: OptionalPreferences) => {
    saveTrineCookieConsent(next);
    setPreferences(next);
    setShowBanner(false);
    setSettingsOpen(false);
  };

  const chooseAll = () => save({ functional: true, analytics: true, marketing: true });
  const rejectOptional = () => save(EMPTY_PREFERENCES);

  if (!ready) return null;

  return (
    <>
      {showBanner && (
        <section
          aria-label={ui("Cookie preferences")}
          className="fixed inset-x-3 bottom-20 z-[80] mx-auto max-w-2xl rounded-2xl border border-border bg-card p-4 shadow-2xl sm:inset-x-auto sm:bottom-5 sm:left-5 sm:right-auto sm:w-[min(42rem,calc(100vw-2.5rem))] sm:p-5"
          dir="auto"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Cookie className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-foreground">{ui("Your privacy matters to us")}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {ui("TRINE uses essential storage to keep the platform secure and working. With your permission, we can also remember preferences and use optional analytics or marketing technologies.")}
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button onClick={chooseAll} className="sm:flex-1">{ui("Accept All")}</Button>
                <Button onClick={rejectOptional} variant="outline" className="sm:flex-1">{ui("Reject Optional")}</Button>
                <Button onClick={() => setSettingsOpen(true)} variant="ghost" className="sm:flex-1">
                  <Settings2 className="h-4 w-4" /> {ui("Customize")}
                </Button>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {ui("You can change your choices at any time from Cookie Settings in the footer.")}
              </p>
            </div>
          </div>
        </section>
      )}

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg" dir="auto">
          <DialogHeader>
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <DialogTitle>{ui("Cookie Settings")}</DialogTitle>
            <DialogDescription>
              {ui("Choose which optional technologies TRINE may use. Essential storage is always active because the platform needs it to work securely.")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
              <div className="min-w-0">
                <p className="font-medium">{ui("Essential")}</p>
                <p className="mt-1 text-sm text-muted-foreground">{ui("Required for core features, account security, and remembering your consent choice.")}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs text-muted-foreground">{ui("Always on")}</span>
                <Switch checked disabled aria-label={ui("Essential cookies are always on")} />
              </div>
            </div>

            {([
              ["functional", "Functional", "Remember choices such as language and interface preferences."],
              ["analytics", "Analytics", "Help us understand platform usage and improve TRINE. These tools stay off until you consent."],
              ["marketing", "Marketing", "Allow marketing measurement and relevant campaign technologies. These stay off until you consent."],
            ] as const).map(([key, title, description]) => (
              <div key={key} className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
                <div className="min-w-0">
                  <p className="font-medium">{ui(title)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{ui(description)}</p>
                </div>
                <Switch
                  checked={preferences[key]}
                  onCheckedChange={(checked) => setPreferences((current) => ({ ...current, [key]: checked }))}
                  aria-label={ui("Enable {{category}}", { category: ui(title) })}
                />
              </div>
            ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={rejectOptional}>{ui("Reject Optional")}</Button>
            <Button onClick={() => save(preferences)}>{ui("Save My Choices")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
