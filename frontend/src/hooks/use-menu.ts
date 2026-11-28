import { useEffect } from 'react'

import { $api } from '@/lib/api'
import { getToken } from '@/lib/token'

import type { MenuItem as MenuItemDto } from '@/bindings/MenuItem'
import type { MenuSection as MenuSectionDto } from '@/bindings/MenuSection'

export type MenuSection = MenuSectionDto
export type MenuItem = MenuItemDto

export const MENU_QUERY_KEY = ['get', '/api/internal/me/menu'] as const

const MENU_SYNC_CHANNEL = 'app-menu-sync'

/** Tell every open tab on this browser that the server-side menu configuration changed. */
export function announceMenuChanged() {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(MENU_SYNC_CHANNEL)
  channel.postMessage('changed')
  channel.close()
}

/** useMenu — the current user's navigation, from the server (`src/views/me.rs` `MENU`). */
export function useMenu() {
  const query = $api.useQuery(
    'get',
    '/api/internal/me/menu',
    {},
    {
      enabled: !!getToken(),
      // Role changes made on another device show up within a minute.
      refetchInterval: 60_000,
      refetchOnWindowFocus: true,
      // Many components read this hook; a page change must not refetch it.
      refetchOnMount: false,
    },
  )
  const { refetch } = query

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(MENU_SYNC_CHANNEL)
    const refresh = () => void refetch()
    channel.addEventListener('message', refresh)
    return () => {
      channel.removeEventListener('message', refresh)
      channel.close()
    }
  }, [refetch])

  return {
    sections: query.data?.sections ?? [],
    isLoading: query.isLoading,
  }
}
