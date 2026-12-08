import { useUi } from "@/i18n/ui";
import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  const ui = useUi();

  return (
    <footer className="border-t border-border/50 py-5">
      <nav aria-label={ui("Legal information")} className="mx-auto flex max-w-7xl items-center justify-center gap-6 px-6 text-sm text-muted-foreground">
        <Link to="/privacy" className="transition-colors hover:text-foreground hover:underline">
          {ui("Privacy")}
        </Link>
        <Link to="/terms" className="transition-colors hover:text-foreground hover:underline">
          {ui("Terms")}
        </Link>
      </nav>
    </footer>
  );
}
