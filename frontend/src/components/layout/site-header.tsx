import { useLocation } from '@tanstack/react-router'
import { Search } from 'lucide-react'

import { MobilePageTitle } from '@/components/layout/mobile-page-title'
import { NotificationBell } from '@/components/layout/notification-bell'
import { UserNav } from '@/components/layout/user-nav'
import { ThemeModeToggle } from '@/components/themes/theme-mode-toggle'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { bestMenuMatch, useActivePanelSectionKey } from '@/hooks/use-active-panel-section'
import { useBreadcrumbDetail } from '@/lib/breadcrumb-detail'
import { useMenu } from '@/hooks/use-menu'
import { openCommandPalette } from '@/modules/core/search/command-palette'

export function SiteHeader() {
  // Only modules that have a sub-menu panel are listed here.
  const hasPanel = Boolean(useActivePanelSectionKey())
  const location = useLocation()
  const { sections } = useMenu()
  const detail = useBreadcrumbDetail()

  const currentMatch = (() => {
    if (location.pathname === '/dashboard') return { section: null, item: 'Dashboard' }
    if (location.pathname.startsWith('/account')) return { section: null, item: 'Akun' }
    return bestMenuMatch(sections, location.pathname) ?? { section: null, item: 'Dashboard' }
  })()

  return (
    <header data-app-header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-4 backdrop-blur transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 supports-[backdrop-filter]:bg-background/80">
      <div className="flex items-center gap-2">
        {hasPanel && (
          <>
            <SidebarTrigger className="-ml-1 hidden md:inline-flex" />
            <Separator orientation="vertical" className="mr-2 hidden h-4 md:block" />
          </>
        )}
        <MobilePageTitle />
        <div className="hidden md:block">
          <Breadcrumb>
            <BreadcrumbList>
              {currentMatch.section ? (
                <>
                  <BreadcrumbItem>
                    <span className="text-xs text-muted-foreground">{currentMatch.section}</span>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    {detail === null ? <BreadcrumbPage>{currentMatch.item}</BreadcrumbPage> : <span className="text-xs text-muted-foreground">{currentMatch.item}</span>}
                  </BreadcrumbItem>
                  {detail === null ? null : (
                    <>
                      <BreadcrumbSeparator />
                      <BreadcrumbItem>
                        <BreadcrumbPage>{detail}</BreadcrumbPage>
                      </BreadcrumbItem>
                    </>
                  )}
                </>
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage>{currentMatch.item}</BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          data-tour="app-search"
          onClick={openCommandPalette}
          className="hidden h-9 gap-2 text-sm font-normal text-muted-foreground duration-200 ease-out motion-safe:hover:scale-[1.03] motion-safe:active:scale-[0.98] md:inline-flex"
          aria-label="Pencarian global"
        >
          <Search className="size-4" />
          <span className="hidden lg:inline">Cari…</span>
          <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] lg:inline">
            ⌘K
          </kbd>
        </Button>
        {/* Icon buttons grow on hover; their popovers are portaled, so this never reaches menus. */}
        <div className="flex items-center gap-2 [&_button]:duration-200 [&_button]:ease-out motion-safe:[&_button:active]:scale-95 motion-safe:[&_button:hover]:scale-110">
          <div className="hidden md:block">
            <ThemeModeToggle />
          </div>
          <NotificationBell />
          <UserNav />
        </div>
      </div>
    </header>
  )
}
