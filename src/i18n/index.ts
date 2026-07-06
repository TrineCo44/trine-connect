import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import ar from "./ar.json";

export const LANGUAGES = [
  { code: "en", label: "English", dir: "ltr" as const },
  { code: "ar", label: "العربية", dir: "rtl" as const },
];

export function initI18n() {
  if (i18n.isInitialized) return i18n;
  const detector = typeof window !== "undefined" ? LanguageDetector : undefined;
  const chain = detector ? i18n.use(detector) : i18n;
  chain.use(initReactI18next).init({
    resources: { en: { translation: en }, ar: { translation: ar } },
    fallbackLng: "en",
    supportedLngs: ["en", "ar"],
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: "trine-lang",
    },
  });
  return i18n;
}

export function dirFor(lang: string): "ltr" | "rtl" {
  return lang?.startsWith("ar") ? "rtl" : "ltr";
}

export default i18n;
