// src/components/LanguageToggle.tsx
import { useLang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

export function LanguageToggle() {
  const { lang, setLang } = useLang();

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setLang(lang === "en" ? "ar" : "en")}
      className="text-xs"
    >
      {lang === "en" ? "العربية" : "English"}
    </Button>
  );
}

// Usage:
// 1. Wrap your app root (e.g. in main.tsx or App.tsx) with <LangProvider>...</LangProvider>
// 2. Drop <LanguageToggle /> into your top nav bar
// 3. Use `const { t } = useLang();` in any component, then `t("nav.browse")` etc.
//    to render translated strings, adding more keys to src/lib/i18n.ts as needed.
