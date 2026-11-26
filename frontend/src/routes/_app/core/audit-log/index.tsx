import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { AuditLogPage } from "@/modules/core/audit/audit-log-page";

export const Route = createFileRoute("/_app/core/audit-log/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.CORE_AUDIT_READ),
  component: AuditLogPage,
});
