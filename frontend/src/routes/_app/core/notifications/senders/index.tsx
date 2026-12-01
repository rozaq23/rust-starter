import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { SendersPage } from "@/modules/core/notifications/senders-page";

export const Route = createFileRoute("/_app/core/notifications/senders/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.NOTIFY_SENDERS_READ),
  component: SendersPage,
});
