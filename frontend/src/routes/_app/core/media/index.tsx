import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { MediaPage } from "@/modules/core/media/media-page";

export const Route = createFileRoute("/_app/core/media/")({
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.CORE_MEDIA_READ),
  component: MediaPage,
});
