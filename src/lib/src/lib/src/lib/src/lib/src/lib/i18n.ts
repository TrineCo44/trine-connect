// src/lib/i18n.ts
// Lightweight i18n setup without extra dependencies. If your project
// already uses react-i18next elsewhere (some earlier Lovable batches
// added Arabic strings), prefer wiring these translations into that
// setup instead of running two systems side by side.
import { createContext, useContext, useState, ReactNode, createElement } from "react";

export type Lang = "en" | "ar";

const translations: Record<Lang, Record<string, string>> = {
  en: {
    "nav.browse": "Browse Jobs",
    "nav.myJobs": "My Jobs",
    "nav.messages": "Messages",
    "nav.proposals": "Proposals",
    "nav.contracts": "Contracts",
    "nav.bookmarks": "Bookmarks",
    "action.postJob": "Post a Job",
    "action.addFunds": "Add funds",
    "action.withdrawFunds": "Withdraw funds",
    "action.settings": "Settings",
    "action.logout": "Logout",
  },
  ar: {
    "nav.browse": "تصفح الوظائف",
    "nav.myJobs": "وظائفي",
    "nav.messages": "الرسائل",
    "nav.proposals": "العروض",
    "nav.contracts": "العقود",
    "nav.bookmarks": "المحفوظات",
    "action.postJob": "انشر وظيفة",
    "action.addFunds": "إضافة رصيد",
    "action.withdrawFunds": "سحب الأموال",
    "action.settings": "الإعدادات",
    "action.logout": "تسجيل الخروج",
  },
};

interface LangContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
  dir: "ltr" | "rtl";
}

const LangContext = createContext<LangContextValue | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const stored = typeof window !== "undefined" ? localStorage.getItem("trine-lang") : null;
    return (stored as Lang) || "en";
  });

  function setLang(newLang: Lang) {
    setLangState(newLang);
    localStorage.setItem("trine-lang", newLang);
    document.documentElement.dir = newLang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = newLang;
  }

  function t(key: string): string {
    return translations[lang][key] ?? key;
  }

  const value: LangContextValue = {
    lang,
    setLang,
    t,
    dir: lang === "ar" ? "rtl" : "ltr",
  };

  return createElement(LangContext.Provider, { value }, children);
}

export function useLang(): LangContextValue {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used within a LangProvider");
  return ctx;
}
