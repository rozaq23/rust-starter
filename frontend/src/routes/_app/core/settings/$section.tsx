import { createFileRoute } from "@tanstack/react-router";

import { settingsPermission } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { SettingsPage } from "@/modules/core/settings/settings-page";

/** One group of application settings: /core/settings/general | security | display. */
export const Route = createFileRoute("/_app/core/settings/$section")({
  beforeLoad: ({ context, params }) =>
    requirePermission(context.permissions, settingsPermission(params.section, "read")),
  component: SettingsSection,
});

function SettingsSection() {
  const { section } = Route.useParams();
  return <SettingsPage section={section} />;
}
