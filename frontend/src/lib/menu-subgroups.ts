// A groupLabel "Parent / Child" renders as sub-heading "Child" inside collapsible group "Parent".
export const SUBGROUP_SEPARATOR = ' / '

/** The settings group always closes a section, whatever module order put it earlier. */
export const SETTINGS_GROUP = 'Pengaturan'

export interface MenuSubgroup<T> {
  label: string | null
  items: T[]
}

export interface NestedMenuGroup<T> {
  label: string
  subgroups: MenuSubgroup<T>[]
}

/** Folds "Parent / Child" groups under one parent, keeping first-appearance order. */
export function nestMenuGroups<T>(groups: { label: string; items: T[] }[]): NestedMenuGroup<T>[] {
  const nested: NestedMenuGroup<T>[] = []
  const byParent = new Map<string, NestedMenuGroup<T>>()
  for (const group of groups) {
    const cut = group.label.indexOf(SUBGROUP_SEPARATOR)
    const parent = cut === -1 ? group.label : group.label.slice(0, cut)
    const child = cut === -1 ? null : group.label.slice(cut + SUBGROUP_SEPARATOR.length)
    let entry = byParent.get(parent)
    if (!entry) {
      entry = { label: parent, subgroups: [] }
      byParent.set(parent, entry)
      nested.push(entry)
    }
    entry.subgroups.push({ label: child, items: group.items })
  }
  return [
    ...nested.filter((g) => g.label !== SETTINGS_GROUP),
    ...nested.filter((g) => g.label === SETTINGS_GROUP),
  ]
}

export const nestedGroupItems = <T>(group: NestedMenuGroup<T>): T[] =>
  group.subgroups.flatMap((s) => s.items)

/** Icon name for a collapsible group: settings gets the cog, others borrow their first item's. */
export const nestedGroupIcon = <T extends { icon?: string | null }>(group: NestedMenuGroup<T>) =>
  group.label === SETTINGS_GROUP ? 'settings' : (nestedGroupItems(group)[0]?.icon ?? null)
