import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'

import { AppSidebar } from '@/components/layout/app-sidebar'
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import { SiteFooter } from '@/components/layout/site-footer'
import { BackToTop } from '@/components/layout/back-to-top'
import { SiteHeader } from '@/components/layout/site-header'
import { RouteError } from '@/components/shared/route-error'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { APP_PATHS } from '@/config/app-paths'
import { $api } from '@/lib/api'
import { loadPermissions } from '@/lib/route-guards'
import { getToken } from '@/lib/token'
import { AnnouncementDialog } from '@/modules/core/announcements/announcement-dialog'
import { AnnouncementPinned } from '@/modules/core/announcements/announcement-pinned'
import { ImpersonationBanner } from '@/modules/core/iam/impersonation-banner'
import { CommandPalette } from '@/modules/core/search/command-palette'

/** The pathless `_app` layout, wrapping every authenticated page. */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    if (!getToken()) {
      throw redirect({ to: '/' })
    }
    // 2FA policy (Pengaturan Sistem → Keamanan): until it is on, only the security page opens.
    const profile = await context.queryClient.ensureQueryData(
      $api.queryOptions('get', '/api/internal/me/profile', {}),
    )
    if (profile.mfaSetupRequired && location.pathname !== APP_PATHS.SETTINGS_SECURITY) {
      throw redirect({ to: APP_PATHS.SETTINGS_SECURITY })
    }
    // Available to child guards as `context.permissions`.
    const permissions = await loadPermissions(context.queryClient)
    return { permissions }
  },
  component: AppLayout,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

function AppLayout() {
  return (
    <SidebarProvider
      style={
        {
          '--sidebar-width': 'calc(var(--spacing) * 72)',
        } as React.CSSProperties
      }
    >
      <AppSidebar />
      <CommandPalette />
      <SidebarInset>
        <SiteHeader />
        <ImpersonationBanner />
        <AnnouncementPinned />
        <AnnouncementDialog />
        <div className="flex min-w-0 flex-1 animate-in flex-col pb-20 duration-300 fade-in slide-in-from-bottom-4 md:pb-0">
          <Outlet />
        </div>
        {/* Footer hanya desktop; di mobile diganti bottom nav */}
        <div className="mt-auto hidden md:block">
          <SiteFooter />
        </div>
        <MobileBottomNav />
        <BackToTop />
      </SidebarInset>
    </SidebarProvider>
  )
}
