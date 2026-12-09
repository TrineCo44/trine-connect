export type CookieCategory = "functional" | "analytics" | "marketing";

export interface TrineCookieConsent {
  essential: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
  version: 1;
}

export const TRINE_COOKIE_CONSENT_KEY = "trine-cookie-consent";
const CONSENT_VERSION = 1;

export function readTrineCookieConsent(): TrineCookieConsent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TRINE_COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<TrineCookieConsent>;
    if (value.version !== CONSENT_VERSION || value.essential !== true) return null;
    return {
      essential: true,
      functional: value.functional === true,
      analytics: value.analytics === true,
      marketing: value.marketing === true,
      updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
      version: CONSENT_VERSION,
    };
  } catch {
    return null;
  }
}

export function saveTrineCookieConsent(
  preferences: Pick<TrineCookieConsent, "functional" | "analytics" | "marketing">,
): TrineCookieConsent {
  const consent: TrineCookieConsent = {
    essential: true,
    functional: preferences.functional,
    analytics: preferences.analytics,
    marketing: preferences.marketing,
    updatedAt: new Date().toISOString(),
    version: CONSENT_VERSION,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(TRINE_COOKIE_CONSENT_KEY, JSON.stringify(consent));
    } catch {
      // The consent UI still works for this visit if browser storage is unavailable.
    }
  }
  return consent;
}

/** Check this before initializing any optional analytics or marketing integration. */
export function hasTrineCookieConsent(category: CookieCategory): boolean {
  if (category === "functional" || category === "analytics" || category === "marketing") {
    return readTrineCookieConsent()?.[category] === true;
  }
  return true;
}
