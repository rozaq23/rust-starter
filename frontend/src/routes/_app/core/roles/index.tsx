import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { RolesTable } from "@/modules/core/iam/roles-table";

/** Roles management (T2.13 / T2.20). */
export const Route = createFileRoute("/_app/core/roles/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.IAM_ROLE_READ),
  component: RolesTable,
});
