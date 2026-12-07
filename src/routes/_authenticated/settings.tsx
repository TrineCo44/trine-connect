import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/routes/_authenticated/profile";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [
    { title: "Settings and preferences — Trine" },
    { name: "description", content: "Manage your Trine language, notifications, privacy and account preferences." },
    { property: "og:title", content: "Settings and preferences — Trine" },
    { property: "og:description", content: "Manage your Trine language, notifications, privacy and account preferences." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <ProfilePage mode="settings" />,
});
