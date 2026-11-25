import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { PermissionsCatalogPage } from "@/modules/core/iam/permissions-catalog-page";

/** Read-only RBAC permission catalog. */
export const Route = createFileRoute("/_app/core/permissions/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.IAM_PERMISSION_READ),
  component: PermissionsCatalogPage,
});
