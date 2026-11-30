import { createFileRoute } from "@tanstack/react-router";

import { PERMISSIONS } from "@/lib/rbac";
import { requirePermission } from "@/lib/route-guards";
import { MediaPage } from "@/modules/core/media/media-page";

export const Route = createFileRoute("/_app/core/media/")({
  validateSearch: (search: Record<string, unknown>): { folder?: string } => ({
    folder: typeof search.folder === "string" && search.folder.startsWith("/") ? search.folder : undefined,
  }),
  beforeLoad: ({ context }) => requirePermission(context.permissions, PERMISSIONS.CORE_MEDIA_READ),
  component: function MediaRoute() {
    const { folder = "/" } = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <MediaPage
        folder={folder}
        onOpenFolder={(path) => void navigate({ search: { folder: path === "/" ? undefined : path } })}
      />
    );
  },
});
