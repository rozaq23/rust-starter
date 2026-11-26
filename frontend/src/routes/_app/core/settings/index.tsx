import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { SettingsPage } from "@/modules/core/settings/settings-page";

/** Application settings (key/group/value, catalog in src/models/app_settings.rs). */
export const Route = createFileRoute("/_app/core/settings/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.CORE_SETTING_READ),
  component: SettingsPage,
});
