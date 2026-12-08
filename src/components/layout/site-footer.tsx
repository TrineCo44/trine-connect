import { useUi } from "@/i18n/ui";
import { Link } from "@tanstack/react-router";

export function LegalLinks() {
  const ui = useUi();

  return (
    <nav aria-label={ui("Legal")} className="mx-auto flex items-center justify-center gap-6 px-6 py-3 text-sm text-muted-foreground">
      <Link to="/privacy" className="transition-colors hover:text-foreground hover:underline">
        {ui("Privacy")}
      </Link>
      <Link to="/terms" className="transition-colors hover:text-foreground hover:underline">
        {ui("Terms")}
      </Link>
    </nav>
  );
}
