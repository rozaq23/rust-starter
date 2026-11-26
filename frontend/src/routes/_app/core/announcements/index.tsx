import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { AnnouncementsPage } from "@/modules/core/announcements/announcements-page";

export const Route = createFileRoute("/_app/core/announcements/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.CORE_ANNOUNCEMENT_READ),
  component: AnnouncementsPage,
});
