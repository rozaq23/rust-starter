import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { DeliveriesPage } from "@/modules/core/notifications/deliveries-page";

export const Route = createFileRoute("/_app/core/notifications/deliveries/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.NOTIFY_DELIVERIES_READ),
  component: DeliveriesPage,
});
