import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Backwards-compatible settings URL.
 * The existing /profile page contains all account settings tabs, so keep one
 * canonical settings experience instead of duplicating the form and queries.
 */
export const Route = createFileRoute("/_authenticated/settings")({
  beforeLoad: () => {
    throw redirect({ to: "/profile", replace: true });
  },
});
