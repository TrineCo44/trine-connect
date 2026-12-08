import { useUi } from "@/i18n/ui";
import { useLang } from "@/hooks/use-lang";
import { Button } from "@/components/ui/button";

export function LangToggle() {
  const ui = useUi();
  const { lang, setLang, languages } = useLang();
  return (
    <div role="group" aria-label={ui("Language")} className="flex shrink-0 items-center gap-1">
      {languages.map((language) => {
        const selected = lang === language.code;
        return (
          <Button
            key={language.code}
            type="button"
            size="sm"
            variant="ghost"
            aria-label={language.label}
            aria-pressed={selected}
            onClick={() => void setLang(language.code)}
            className={selected
              ? "border border-primary-foreground bg-primary-foreground px-2 text-primary hover:bg-primary-foreground/90 hover:text-primary min-[380px]:px-3"
              : "border border-primary-foreground/60 px-2 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground min-[380px]:px-3"}
          >
            {language.code === "en" ? (
              <><span className="min-[380px]:hidden">EN</span><span className="hidden min-[380px]:inline">English</span></>
            ) : language.label}
          </Button>
        );
      })}
    </div>
  );
}
