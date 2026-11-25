import type { ReactNode } from "react";

import { useMe } from "@/hooks/use-me";

import type { Permission } from "@/lib/rbac";

/** Renders `children` only when the current user holds the required permission. */
export function ShowForPermission({
  permission,
  anyOf,
  allOf,
  fallback = null,
  children,
}: {
  permission?: Permission;
  anyOf?: readonly Permission[];
  allOf?: readonly Permission[];
  fallback?: ReactNode;
  children: ReactNode;
}): ReactNode {
  const { can, canAny, canAll } = useMe();

  const allowed =
    (permission === undefined || can(permission)) &&
    (anyOf === undefined || canAny(anyOf)) &&
    (allOf === undefined || canAll(allOf));

  return allowed ? children : fallback;
}
