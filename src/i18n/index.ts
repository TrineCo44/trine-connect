import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import ar from "./ar.json";

export const LANGUAGES = [
  { code: "en", label: "English", dir: "ltr" as const },
  { code: "ar", label: "العربية", dir: "rtl" as const },
];

export function initI18n() {
  if (i18n.isInitialized) return i18n;
  i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, ar: { translation: ar } },
    fallbackLng: "en",
    lng: "en",
    supportedLngs: ["en", "ar"],
    interpolation: {
      escapeValue: false,
      format: (value: unknown, _format: string, lng: string) =>
        typeof value === "number" && lng?.startsWith("ar")
          ? new Intl.NumberFormat("ar").format(value)
          : String(value),
    },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: "trine-lang",
    },
  });
  return i18n;
}

export function syncClientLanguage() {
  if (typeof window === "undefined") return;
  const saved = localStorage.getItem("trine-lang");
  const lang = saved === "ar" || saved === "en" ? saved : navigator.language.startsWith("ar") ? "ar" : "en";
  void i18n.changeLanguage(lang);
}

export function dirFor(lang: string): "ltr" | "rtl" {
  return lang?.startsWith("ar") ? "rtl" : "ltr";
}

export default i18n;
