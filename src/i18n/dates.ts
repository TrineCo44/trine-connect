import { format as dateFormat, formatDistanceToNowStrict as distance, type FormatOptions, type FormatDistanceToNowStrictOptions } from "date-fns";
import { ar, enUS } from "date-fns/locale";
import i18n from "@/i18n";
export const appLocale = () => i18n.language?.startsWith("ar") ? "ar-EG" : "en-US";
export const format = (date: Parameters<typeof dateFormat>[0], pattern: string, options?: FormatOptions) => dateFormat(date, pattern, { ...options, locale: i18n.language?.startsWith("ar") ? ar : enUS });
export const formatDistanceToNowStrict = (date: Parameters<typeof distance>[0], options?: FormatDistanceToNowStrictOptions) => distance(date, { ...options, locale: i18n.language?.startsWith("ar") ? ar : enUS });
