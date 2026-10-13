import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import i18n from "@/i18n";
import phrases from "./ui-ar.json";

/** For platform-owned copy only; never pass user messages or project descriptions. */
export function ui(text: string, values?: Record<string, string | number>): string {
  const key = text.replace(/\s+/g, " ").trim();
  const translated = i18n.language?.startsWith("ar")
    ? (phrases as Record<string, string>)[key] ?? text
    : text.replace(/&amp;/g, "&");
  return translated.replace(/\{\{(\w+)\}\}/g, (match, name: string) => String(values?.[name] ?? match));
}

/** Subscribe each consuming component to language changes, including memoized views. */
export function useUi() {
  const { i18n: instance } = useTranslation();
  const language = instance.language;
  return useCallback((text: string, values?: Record<string, string | number>) => {
    // Dependency deliberately follows the selected language for memoized copy.
    void language;
    return ui(text, values);
  }, [language]);
}
