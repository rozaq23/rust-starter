/** `Gudang & Retur` -> `gudang_retur`; empty when the group has no usable letters. */
export function roleKeyPrefix(groupName: string): string {
  return groupName
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, '_')
    .replace(/^[^a-z]+/u, '')
    .replace(/_+$/u, '')
}

/** The stored key: group prefix plus the typed part, never doubled. */
export function roleKeyWithGroup(groupName: string, typed: string): string {
  const prefix = roleKeyPrefix(groupName)
  const rest = typed.trim()
  if (!prefix || rest === prefix || rest.startsWith(`${prefix}_`)) return rest
  return `${prefix}_${rest}`
}

/** Mirrors the API: a group change swaps the old prefix for the new one. */
export function regroupRoleKey(key: string, oldGroup: string, newGroup: string): string {
  const oldPrefix = roleKeyPrefix(oldGroup)
  const base = oldPrefix && key.startsWith(`${oldPrefix}_`) ? key.slice(oldPrefix.length + 1) : key
  return roleKeyWithGroup(newGroup, base)
}
