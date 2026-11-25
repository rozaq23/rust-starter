import { useLocation } from '@tanstack/react-router'
import { useMemo } from 'react'

import { useMenu } from '@/hooks/use-menu'

import type { MenuSection } from '@/hooks/use-menu'

/** A section with a single ungrouped item (e.g. Dashboard, Toko) is a direct rail link, not a panel opener. */
export function isLinkSection(section: MenuSection): boolean {
  return section.items.length === 1 && !section.items[0].groupLabel
}

export function matchRoute(pathname: string, route: string): boolean {
  return route === '/dashboard'
    ? pathname === route
    : pathname === route || pathname.startsWith(route + '/')
}

/** The route among `routes` owning `pathname`: the longest matching prefix. */
export function ownerRoute(routes: string[], pathname: string): string | undefined {
  let best: string | undefined
  for (const route of routes) {
    if (matchRoute(pathname, route) && (!best || route.length > best.length)) best = route
  }
  return best
}

/** The menu item owning `pathname`, as the sidebar picks it. */
export function bestMenuMatch(
  sections: MenuSection[],
  pathname: string,
): { section: string; item: string } | null {
  const route = ownerRoute(sections.flatMap((s) => s.items.map((it) => it.route)), pathname)
  for (const section of sections) {
    const item = section.items.find((it) => it.route === route)
    if (item) return { section: section.label, item: item.label }
  }
  return null
}

/** Key of the module section whose panel owns the current route, or `undefined`. */
export function useActivePanelSectionKey(): string | undefined {
  const { sections } = useMenu()
  const { pathname } = useLocation()

  return useMemo(() => {
    const panelSections = sections.filter((s) => !isLinkSection(s))
    const exact = panelSections.find((s) => s.items.some((it) => matchRoute(pathname, it.route)))
    if (exact) return exact.key
    // Fallback: claim the route by its shared top-level segment.
    const seg = pathname.split('/')[1]
    return seg
      ? panelSections.find((s) => s.items.some((it) => it.route.split('/')[1] === seg))?.key
      : undefined
  }, [sections, pathname])
}
