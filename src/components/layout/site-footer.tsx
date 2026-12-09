import { useTranslation } from "@/i18n/use-translation";
import { useUi } from "@/i18n/ui";
import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  const { t } = useTranslation();
  const ui = useUi();
  return (
    <footer className="mt-24 border-t border-border/60 bg-sand/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <div className="flex items-center">
            <span aria-label={t("brand.name")} className="select-none font-sans text-2xl font-bold leading-none">
              <span className="text-primary">T</span>
              <span className="text-foreground">rine</span>
            </span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{t("footer.tagline")}</p>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-primary">{t("footer.product")}</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li><Link to="/jobs" className="hover:text-foreground">{t("nav.browseJobs")}</Link></li>
            <li><Link to="/freelancers" className="hover:text-foreground">{t("nav.findFreelancers")}</Link></li>
            <li><Link to="/how-it-works" className="hover:text-foreground">{t("nav.howItWorks")}</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-primary">{t("footer.resources")}</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li><Link to="/auth" className="transition-colors hover:text-primary hover:underline">{t("nav.signIn")}</Link></li>
            <li><Link to="/help" className="transition-colors hover:text-primary hover:underline">{ui("Help & support")}</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-primary">{t("footer.legal")}</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li><Link to="/terms" className="transition-colors hover:text-primary hover:underline">{t("footer.terms")}</Link></li>
            <li><Link to="/privacy" className="transition-colors hover:text-primary hover:underline">{t("footer.privacy")}</Link></li>
            <li><button type="button" onClick={() => window.dispatchEvent(new Event("trine:open-cookie-settings"))} className="text-start transition-colors hover:text-primary hover:underline">{ui("Cookie Settings")}</button></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60 py-5 text-center text-xs text-muted-foreground">
        {t("footer.copyright", { year: new Date().getFullYear() })}
      </div>
    </footer>
  );
}
