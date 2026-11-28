import { useMemo } from "react";

import { $api } from "@/lib/api";
import { hasAllPermissions, hasAnyPermission, hasPermission } from "@/lib/rbac";
import { getToken, getUser } from "@/lib/token";

import type { Permission, RoleType } from "@/lib/rbac";

/** useMe — the current user's effective authorization, from the server. */
export function useMe() {
  const user = getUser();
  const role = (user?.role ?? null) as RoleType | null;

  const query = $api.useQuery(
    "get",
    "/api/internal/me/permissions",
    {},
    { enabled: !!getToken() },
  );

  const held = useMemo(
    () => new Set<Permission>(query.data?.permissions ?? []),
    [query.data],
  );

  return {
    user,
    role,
    isSuperAdmin: query.data?.isSuperAdmin ?? false,
    permissions: held,
    isLoading: query.isLoading,
    /** True when the user holds `permission`. */
    can: (permission: Permission) => hasPermission(held, permission),
    /** True when the user holds at least one of `permissions`. */
    canAny: (permissions: readonly Permission[]) => hasAnyPermission(held, permissions),
    /** True when the user holds every one of `permissions`. */
    canAll: (permissions: readonly Permission[]) => hasAllPermissions(held, permissions),
    /** Row scope for a held permission; 'ALL' until the server sends scopes, the server still filters rows. */
    scopeOf: (permission: Permission): "ALL" | null => (hasPermission(held, permission) ? "ALL" : null),
  };
}
