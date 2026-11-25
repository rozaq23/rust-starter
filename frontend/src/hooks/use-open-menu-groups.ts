import { useState } from 'react'

const OPEN_GROUPS_KEY = 'sidebar-open-groups'

// Sub-groups start closed; the ones a user opens are remembered per browser.
export function useOpenMenuGroups(): [string[], (id: string, open: boolean) => void] {
  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY) ?? '[]') as string[]
    } catch {
      return []
    }
  })
  const toggleGroup = (id: string, open: boolean) =>
    setOpenGroups((prev) => {
      const next = open ? [...new Set([...prev, id])] : prev.filter((g) => g !== id)
      try {
        localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  return [openGroups, toggleGroup]
}
