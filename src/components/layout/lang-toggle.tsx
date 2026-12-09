import { useUi } from "@/i18n/ui";
import { useLang } from "@/hooks/use-lang";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown, Languages } from "lucide-react";

export function LangToggle() {
  const ui = useUi();
  const { lang, setLang, languages } = useLang();
  const currentLanguage = languages.find((language) => language.code === lang) ?? languages[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={ui("Language")}
          className="flex shrink-0 items-center gap-2 border border-primary-foreground/60 px-3 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
        >
          <Languages className="h-4 w-4" />
          <span>{currentLanguage?.code === "ar" ? "العربية" : "English"}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-75" />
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
