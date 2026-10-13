import { useTranslation } from "react-i18next";
import { useEffect } from "react";
import { LANGUAGES, dirFor } from "@/i18n";

export function useLang() {
  const { i18n } = useTranslation();
  const lang = i18n.language?.split("-")[0] ?? "en";
  const dir = dirFor(lang);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = (code: string) => {
    const next = code === "ar" ? "ar" : "en";
    localStorage.setItem("trine-lang", next);
    return i18n.changeLanguage(next);
  };
  return { lang, dir, setLang, languages: LANGUAGES };
}
