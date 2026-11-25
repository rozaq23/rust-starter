export const DEFAULT_ROLE_KEY = "employee";

export function groupRoles<T extends { groupName?: string | null; name: string; key: string }>(roles: readonly T[]) {
  const groups = new Map<string, T[]>();
  const sortedRoles = roles.toSorted((a, b) =>
    Number(!a.groupName) - Number(!b.groupName) ||
    (a.groupName ?? "").localeCompare(b.groupName ?? "", "id") ||
    a.name.localeCompare(b.name, "id") ||
    a.key.localeCompare(b.key, "id")
  );
  for (const role of sortedRoles) {
    const group = role.groupName || "";
    const members = groups.get(group);
    if (members) members.push(role);
    else groups.set(group, [role]);
  }

  return [...groups];
}
