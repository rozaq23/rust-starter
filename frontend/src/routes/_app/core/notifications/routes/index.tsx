import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { RoutesPage } from "@/modules/core/notifications/routes-page";

export const Route = createFileRoute("/_app/core/notifications/routes/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.NOTIFY_ROUTES_READ),
  component: RoutesPage,
});
