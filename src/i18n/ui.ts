import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import { useHydrated } from "@tanstack/react-router";
import i18n from "@/i18n";
import phrases from "./ui-ar.json";

/** For platform-owned copy only; never pass user messages or project descriptions. */
export function ui(text: string, values?: Record<string, string | number>, language = i18n.language): string {
  const key = text.replace(/\s+/g, " ").trim();
  const translated = language?.startsWith("ar")
    ? (phrases as Record<string, string>)[key] ?? text
    : text.replace(/&amp;/g, "&");
  return translated.replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    const value = values?.[name];
    if (value === undefined || value === null) return match;
    return language?.startsWith("ar") && typeof value === "number"
      ? new Intl.NumberFormat("ar").format(value)
      : String(value);
  });
}

/** Subscribe each consuming component to language changes, including memoized views. */
export function useUi() {
  const { i18n: instance } = useTranslation();
  const hydrated = useHydrated();
  const language = hydrated ? instance.language : "en";
  return useCallback((text: string, values?: Record<string, string | number>) => {
    return ui(text, values, language);
  }, [language]);
}
