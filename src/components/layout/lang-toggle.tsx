import { useUi } from "@/i18n/ui";
import { useLang } from "@/hooks/use-lang";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, Languages } from "lucide-react";

export function LangToggle() {
  const ui = useUi();
  const { lang, setLang, languages } = useLang();
  const currentLanguage = languages.find((language) => language.code === lang) ?? languages[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`${ui("Language")}: ${currentLanguage?.label ?? lang}`}
          title={currentLanguage?.code === "ar" ? "العربية" : "English"}
          className="relative rounded-full border border-primary-foreground/60 bg-primary-foreground/15 text-primary-foreground shadow-sm hover:bg-primary-foreground/25 hover:text-primary-foreground"
        >
          <Languages className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {languages.map((language) => {
          const selected = lang === language.code;
          return (
            <DropdownMenuItem
              key={language.code}
              onSelect={() => void setLang(language.code)}
              aria-label={language.label}
              className="flex cursor-pointer items-center justify-between gap-4"
            >
              <span>{language.code === "ar" ? "العربية" : "English"}</span>
              {selected && <Check className="h-4 w-4 text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
