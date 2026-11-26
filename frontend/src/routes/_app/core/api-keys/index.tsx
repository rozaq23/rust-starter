import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { ApiKeysPage } from "@/modules/core/api-keys/api-keys-page";

export const Route = createFileRoute("/_app/core/api-keys/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.CORE_APIKEY_MANAGE),
  component: ApiKeysPage,
});
