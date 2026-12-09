import { useUi } from "@/i18n/ui";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/600.css";
import "@fontsource/cairo/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { initI18n, dirFor, syncClientLanguage } from "@/i18n";
import { useTranslation } from "@/i18n/use-translation";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Toaster } from "@/components/ui/sonner";
import { TrineAiAssistant } from "@/components/ai/trine-ai-assistant";
import { CookieConsent } from "@/components/privacy/cookie-consent";

initI18n();

function NotFoundComponent() {
  const ui = useUi();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-primary">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-primary">{ui("Page not found")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {ui("The page you're looking for doesn't exist or has been moved.")}
        </p>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
            {ui("Go home")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const ui = useUi();
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-primary">{ui("This page didn't load")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{ui("Something went wrong. Try again or head home.")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >{ui("Try again")}</button>
          <a href="/" className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">{ui("Go home")}</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Trine — Freelance work, held in trust" },
      { name: "description", content: "Trine is an escrow-first freelance marketplace built for Egypt, MENA and Africa. Post jobs, submit proposals, get paid safely with milestone-based escrow." },
      { name: "author", content: "Trine" },
      { property: "og:title", content: "Trine — Freelance work, held in trust" },
      { property: "og:description", content: "Escrow-first freelance marketplace for Egypt, MENA and Africa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/__l5e/assets-v1/c88ec0fc-0e63-403d-b1d4-e94d7fc0bf60/trine-logo.jpg", type: "image/jpeg" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { user } = useAuth();
  const { queryClient } = Route.useRouteContext();
  const { i18n } = useTranslation();
  const router = useRouter();

  useEffect(() => { syncClientLanguage(); }, []);

  useEffect(() => {
    const lang = (i18n.language || "en").split("-")[0];
    document.documentElement.lang = lang;
    document.documentElement.dir = dirFor(lang);
  }, [i18n.language]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        void router.navigate({ to: "/auth", search: { mode: "reset" } });
        return;
      }
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    if (typeof window !== "undefined" && window.location.hash.includes("type=recovery")) {
      void router.navigate({ to: "/auth", search: { mode: "reset" } });
    }
    return () => sub.subscription.unsubscribe();
  }, [queryClient, router]);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen flex-col bg-background">
        <SiteHeader />
        <main className={user ? "flex-1 pb-[calc(4.75rem_+_env(safe-area-inset-bottom))] md:pb-0" : "flex-1"}>
          <Outlet />
        </main>
        <AuthAwareFooter />
        <MobileBottomNav user={user} />
        <TrineAiAssistant hasMobileNav={!!user} />
        <CookieConsent />
      </div>
      <Toaster richColors position="top-center" />
    </QueryClientProvider>
  );
}

function AuthAwareFooter() {
  const { user, loading } = useAuth();
  if (loading || user) return null;
  return <SiteFooter />;
}
