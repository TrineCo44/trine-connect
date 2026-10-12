import { useTranslation } from "react-i18next";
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
  useTranslation();
  return ui;
}
