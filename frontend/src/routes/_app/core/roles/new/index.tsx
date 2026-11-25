import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { RoleEditorPage } from "@/modules/core/iam/role-editor-page";

/** Create a new RBAC role (T2.13). Guarded by `iam.role.create`. */
export const Route = createFileRoute("/_app/core/roles/new/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.IAM_ROLE_CREATE),
  component: () => <RoleEditorPage role={null} />,
});
