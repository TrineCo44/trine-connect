import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Menu, User as UserIcon, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import trineLogo from "@/assets/trine-logo.jpg.asset.json";
import { LangToggle } from "./lang-toggle";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export function SiteHeader() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const nav = [
    { to: "/jobs", label: t("nav.browseJobs") },
    { to: "/freelancers", label: t("nav.findFreelancers") },
    { to: "/how-it-works", label: t("nav.howItWorks") },
  ] as const;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center font-display text-xl font-bold tracking-tight text-foreground" aria-label={t("brand.name")}>
            <img src={trineLogo.url} alt={t("brand.name")} className="h-10 w-auto rounded-full" />
          </Link>
          <nav className="hidden items-center gap-6 md:flex">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                {n.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <LangToggle />
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2">
                  <UserIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">{user.email?.split("@")[0]}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem asChild><Link to="/dashboard">{t("nav.dashboard")}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/messages">{t("nav.messages")}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/contracts">{t("nav.contracts")}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/tracker">{t("nav.tracker")}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/wallet">{t("nav.wallet")}</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/profile">{t("nav.profile")}</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => supabase.auth.signOut()}>
                  <LogOut className="mr-2 h-4 w-4" /> {t("nav.signOut")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link to="/auth">{t("nav.signIn")}</Link>
              </Button>
              <Button size="sm" asChild className="hidden shadow-soft sm:inline-flex">
                <Link to="/auth" search={{ mode: "signup" as const }}>{t("nav.signUp")}</Link>
              </Button>
            </>
          )}

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <div className="mt-8 flex flex-col gap-4">
                {nav.map((n) => (
                  <Link key={n.to} to={n.to} onClick={() => setOpen(false)} className="text-base font-medium">
                    {n.label}
                  </Link>
                ))}
                {!user && (
                  <>
                    <Link to="/auth" onClick={() => setOpen(false)} className="text-base font-medium">{t("nav.signIn")}</Link>
                    <Button asChild onClick={() => setOpen(false)}>
                      <Link to="/auth">{t("nav.signUp")}</Link>
                    </Button>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
