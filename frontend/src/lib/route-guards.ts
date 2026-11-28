import { redirect } from "@tanstack/react-router";

import { APP_PATHS } from "@/config/app-paths";
import { $api } from "@/lib/api";

import type { Permission } from "@/lib/rbac";
import type { QueryClient } from "@tanstack/react-query";

/** Permission-based route guards. */

/** Fetch (and cache) the current user's effective permissions as a Set. */
export async function loadPermissions(queryClient: QueryClient): Promise<Set<Permission>> {
  const data = await queryClient.ensureQueryData($api.queryOptions("get", "/api/internal/me/permissions", {}));
  return new Set<Permission>(data.permissions);
}

/** Requires a permission in a route's `beforeLoad`, redirecting when it is absent. */
export function requirePermission(held: ReadonlySet<Permission>, permission: Permission): void {
  if (!held.has(permission)) {
    throw redirect({ to: APP_PATHS.DASHBOARD });
  }
}

/** Requires at least ONE of `permissions` in a route's `beforeLoad`. */
export function requireAnyPermission(
  held: ReadonlySet<Permission>,
  permissions: readonly Permission[],
): void {
  if (!permissions.some((permission) => held.has(permission))) {
    throw redirect({ to: APP_PATHS.DASHBOARD });
  }
}
