import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { AddressesPage } from "@/modules/core/notifications/addresses-page";

export const Route = createFileRoute("/_app/core/notifications/addresses/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.NOTIFY_ADDRESSES_READ),
  component: AddressesPage,
});
