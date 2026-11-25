import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { RoleEditorLoader } from "@/modules/core/iam/role-editor-page";

/** Edit an existing RBAC role (T2.13). */
export const Route = createFileRoute("/_app/core/roles/$roleId/edit/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.IAM_ROLE_UPDATE),
  component: EditRolePage,
});

function EditRolePage() {
  const { roleId } = Route.useParams();
  return <RoleEditorLoader roleId={roleId} />;
}
