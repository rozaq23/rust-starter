import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { UsersTable } from "@/modules/core/iam/users-table";

/** Users management (T2.20 · FR15.5). */
export const Route = createFileRoute("/_app/core/users/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.IAM_USER_READ),
  component: UsersTable,
});
