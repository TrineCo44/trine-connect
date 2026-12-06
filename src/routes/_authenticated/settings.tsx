import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/routes/_authenticated/profile";

export const Route = createFileRoute("/_authenticated/settings")({
  component: () => <ProfilePage mode="settings" />,
});
