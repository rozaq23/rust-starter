/** `Gudang & Retur` -> `gudang_retur`; empty when the text has no usable letters. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, '_')
    .replace(/^[^a-z]+/u, '')
    .replace(/_+$/u, '')
}

/** A new role's key, made from its group and name: `Admin` + `Agen Dukungan` -> `admin_agen_dukungan`. */
export function roleKey(groupName: string, name: string): string {
  const group = slug(groupName)
  const own = slug(name)
  if (!group || !own || own === group || own.startsWith(`${group}_`)) return own
  return `${group}_${own}`
}
