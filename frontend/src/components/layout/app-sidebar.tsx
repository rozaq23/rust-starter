import { Link, useLocation } from '@tanstack/react-router'
import { ChevronRight, Leaf } from 'lucide-react'
import { useSettings } from '@/contexts/settings-context'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'

import { useModulePanel } from '@/components/layout/use-module-panel'
import { MobileMenu } from '@/components/layout/mobile-menu'
import { WorkspaceSwitcher } from '@/components/layout/workspace-switcher'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  useSidebar,
} from '@/components/ui/sidebar'
import { isLinkSection, matchRoute, ownerRoute } from '@/hooks/use-active-panel-section'
import { useMenu } from '@/hooks/use-menu'
import { useOpenMenuGroups } from '@/hooks/use-open-menu-groups'
import { menuIcon, sectionIcon } from '@/lib/menu-icons'
import { MENU_ITEM_IN, MENU_STAGGER, PANEL_SWAP, SLIDE_TRANSITION } from '@/lib/motion-presets'
import { nestMenuGroups, nestedGroupIcon, nestedGroupItems } from '@/lib/menu-subgroups'
import { cn } from '@/lib/utils'

import type { MenuItem, MenuSection } from '@/hooks/use-menu'

const MotionMenu = motion.create(SidebarMenu)
const MotionMenuItem = motion.create(SidebarMenuItem)

/** ERP shell sidebar: an icon rail plus a module panel (shadcn dual-sidebar). */
export function AppSidebar() {
  const { isMobile, setOpen } = useSidebar()
  const { sections: serverSections } = useMenu()
  const location = useLocation()

  // The rail logo is the Beranda link, so the sections are the server's alone.
  const sections = serverSections

  // Only a multi-item section opens a panel; a single-item one navigates straight there.
  const panelSections = useMemo(() => sections.filter((s) => !isLinkSection(s)), [sections])

  // Which panel section owns the current route (drives the initially-open panel).
  const activeFromRoute = useMemo(() => {
    const exact = panelSections.find((s) =>
      s.items.some((it) => matchRoute(location.pathname, it.route)),
    )
    if (exact) return exact.key
    // Fallback: claim the route by its shared top-level segment.
    const seg = location.pathname.split('/')[1]
    return seg
      ? panelSections.find((s) => s.items.some((it) => it.route.split('/')[1] === seg))?.key
      : undefined
  }, [panelSections, location.pathname])

  const [activeKey, setActiveKey] = useState<string | undefined>(activeFromRoute)

  useModulePanel({ activeFromRoute, pathname: location.pathname, isMobile, setOpen, setActiveKey })

  const activeSection = panelSections.find((s) => s.key === activeKey) ?? panelSections[0]

  if (isMobile) return <MobileSidebar />

  return (
    <DesktopSidebar
      sections={sections}
      active={activeSection}
      setActive={setActiveKey}
      pathname={location.pathname}
    />
  )
}

/** Radix's `ScrollArea` viewport child is `display: table`, so it needs an explicit width. */
const SCROLL_STICKY_FIX = '[&>[data-slot=scroll-area-viewport]>div]:block!'

// ─── Desktop: rail + panel ───
function DesktopSidebar({
  sections,
  active,
  setActive,
  pathname,
}: {
  sections: MenuSection[]
  active: MenuSection | undefined
  setActive: (key: string) => void
  pathname: string
}) {
  const { setOpen, open } = useSidebar()

  return (
    <Sidebar
      data-tour="app-sidebar"
      collapsible="icon"
      className="overflow-hidden *:data-[sidebar=sidebar]:flex-row"
    >
      {/* Rail: one icon per module */}
      <Sidebar collapsible="none" className="w-(--sidebar-width-icon) shrink-0 bg-rail text-rail-foreground">
        <SidebarHeader className="items-center p-2">
          <HomeLogo isActive={matchRoute(pathname, '/dashboard')} />
        </SidebarHeader>
        {/* `overflow-hidden` kills SidebarContent's own scrolling, so the two never nest. */}
        <SidebarContent className="overflow-hidden">
          <ScrollArea className={cn('min-h-0 flex-1', SCROLL_STICKY_FIX)}>
            <SidebarGroup className="p-2">
              <SidebarGroupContent>
                {/* Rail icons arrive one after another, once, when the shell mounts. */}
                <MotionMenu
                  data-tour="app-sidebar-groups"
                  className="items-center gap-1"
                  variants={MENU_STAGGER}
                  initial="hidden"
                  animate="shown"
                >
                  {sections.map((section) =>
                    isLinkSection(section) ? (
                      <RailLink key={section.key} section={section} pathname={pathname} />
                    ) : (
                      <RailPanelButton
                        key={section.key}
                        section={section}
                        isActive={open && active?.key === section.key}
                        onSelect={() => {
                          setActive(section.key)
                          setOpen(true)
                        }}
                      />
                    ),
                  )}
                </MotionMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </ScrollArea>
        </SidebarContent>
      </Sidebar>

      {/* Panel: active module's items. */}
      <Sidebar collapsible="none" className="hidden w-auto min-w-0 flex-1 md:flex">
        <SidebarContent className="overflow-hidden">
          <ScrollArea className={cn('min-h-0 flex-1', SCROLL_STICKY_FIX)}>
            <div className="pb-4">
              {/* Swaps only when another module is picked; the first paint stays still. */}
              <AnimatePresence mode="wait" initial={false}>
                {active && (
                  <motion.div
                    key={active.key}
                    className="flex flex-col gap-2"
                    variants={PANEL_SWAP}
                    initial="hidden"
                    animate="shown"
                    exit="exit"
                  >
                    <SectionGroups section={active} pathname={pathname} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </ScrollArea>
        </SidebarContent>
      </Sidebar>
    </Sidebar>
  )
}

// ─── Rail buttons ───

const RAIL_BUTTON_CLASS =
  'size-8! justify-center rounded-lg p-0! [&>svg]:size-4! group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:[&>svg]:size-4! hover:scale-100 active:scale-100 [&>svg]:transition-[scale] [&>svg]:duration-200 [&>svg]:ease-out hover:[&>svg]:scale-125 active:[&>svg]:scale-95 motion-reduce:[&>svg]:scale-100'

/** Rail buttons stay icon-only whatever the shell's sidebar state is. */
const railTooltip = (label: string) => ({ children: label, hidden: false })

// The filled square is RailActiveMark underneath, so it can slide between icons.
const RAIL_ACTIVE_CLASS =
  'relative text-rail-active-foreground hover:bg-transparent hover:text-rail-active-foreground'
const RAIL_INACTIVE_CLASS =
  'relative text-rail-foreground/75 hover:bg-white/10 hover:text-white focus-visible:ring-rail-active'

/** The active rail icon's filled square; one layoutId, so it glides to the next icon. */
function RailActiveMark() {
  return (
    <motion.span
      layoutId="rail-active"
      transition={SLIDE_TRANSITION}
      className="absolute inset-0 rounded-lg bg-rail-active"
    />
  )
}

/** The brand mark doubles as the Beranda link; a ring marks it while on the dashboard. */
function HomeLogo({ isActive }: { isActive: boolean }) {
  const { settings } = useSettings()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          asChild
          tooltip={railTooltip('Beranda')}
          className={cn(
            RAIL_BUTTON_CLASS,
            'bg-rail-active text-rail-active-foreground hover:bg-rail-active hover:text-rail-active-foreground active:bg-rail-active active:text-rail-active-foreground',
            isActive && 'ring-2 ring-rail-active/60 ring-offset-2 ring-offset-rail',
          )}
        >
          <Link to="/dashboard" aria-label="Beranda" aria-current={isActive ? 'page' : undefined}>
            {settings.logo_url ? <img src={settings.logo_url} alt="" className="size-full rounded-[inherit] object-cover" /> : <Leaf />}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** Rail entry that navigates straight to its item's route — no panel/sub-menu. */
function RailLink({ section, pathname }: { section: MenuSection; pathname: string }) {
  const item = section.items[0]
  const Icon = menuIcon(item.icon)
  const isActive = matchRoute(pathname, item.route)
  return (
    <MotionMenuItem variants={MENU_ITEM_IN}>
      {isActive && <RailActiveMark />}
      <SidebarMenuButton
        asChild
        tooltip={railTooltip(section.label)}
        className={cn(RAIL_BUTTON_CLASS, isActive ? RAIL_ACTIVE_CLASS : RAIL_INACTIVE_CLASS)}
      >
        <Link to={item.route}>
          <Icon />
          <span className="sr-only">{section.label}</span>
        </Link>
      </SidebarMenuButton>
    </MotionMenuItem>
  )
}

/** Rail entry that only opens the module panel: its landing page may be one the user can't open. */
function RailPanelButton({
  section,
  isActive,
  onSelect,
}: {
  section: MenuSection
  isActive: boolean
  onSelect: () => void
}) {
  const Icon = sectionIcon(section.key)
  return (
    <MotionMenuItem variants={MENU_ITEM_IN}>
      {isActive && <RailActiveMark />}
      <SidebarMenuButton
        tooltip={railTooltip(section.label)}
        className={cn(RAIL_BUTTON_CLASS, isActive ? RAIL_ACTIVE_CLASS : RAIL_INACTIVE_CLASS)}
        onClick={onSelect}
      >
        <Icon />
        <span className="sr-only">{section.label}</span>
      </SidebarMenuButton>
    </MotionMenuItem>
  )
}

// ─── Mobile: two-level menu inside the sheet ───
function MobileSidebar() {
  const { setOpenMobile } = useSidebar()
  return (
    <Sidebar>
      <SidebarHeader className="border-b p-2">
        <WorkspaceSwitcher />
      </SidebarHeader>
      <SidebarContent className="overflow-hidden">
        <MobileMenu onNavigate={() => setOpenMobile(false)} />
      </SidebarContent>
    </Sidebar>
  )
}

// ─── Section body: ungrouped items first, then one sub-header per groupLabel ───
function SectionGroups({ section, pathname }: { section: MenuSection; pathname: string }) {
  const { ungrouped, groups } = groupItems(section.items)
  // Resolved once across the WHOLE section: a nested route's parent item can live in another group.
  const activeRoute = ownerRoute(section.items.map((i) => i.route), pathname)
  const [openGroups, toggleGroup] = useOpenMenuGroups()
  return (
    <>
      {(ungrouped.length > 0 || groups.length > 0) && (
        <SidebarGroup>
          <SidebarGroupLabel className={GROUP_LABEL_CLASS}>{section.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {ungrouped.map((item) => (
                <ItemLink key={item.key} item={item} activeRoute={activeRoute} />
              ))}
              {nestMenuGroups(groups).map((group) => {
                const id = `${section.key}:${group.label}`
                const allItems = nestedGroupItems(group)
                const isOpen = allItems.some((i) => i.route === activeRoute) || openGroups.includes(id)
                const Icon = menuIcon(nestedGroupIcon(group), allItems[0].route)
                return (
                  <Collapsible
                    key={group.label}
                    asChild
                    open={isOpen}
                    onOpenChange={(open) => toggleGroup(id, open)}
                  >
                    <MotionMenuItem className="group/collapsible" variants={MENU_ITEM_IN}>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton tooltip={group.label}>
                          <Icon />
                          <span className="min-w-0 flex-1 truncate">{group.label}</span>
                          <ChevronRight className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down motion-reduce:animate-none">
                        <SidebarMenuSub className="mr-0 pr-0">
                          {group.subgroups.flatMap((sub) => [
                            ...(sub.label
                              ? [
                                  <li key={`h:${sub.label}`} className={SUBGROUP_LABEL_CLASS}>
                                    {sub.label}
                                  </li>,
                                ]
                              : []),
                            ...sub.items.map((item) => (
                              <ItemLink key={item.key} item={item} activeRoute={activeRoute} />
                            )),
                          ])}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </MotionMenuItem>
                  </Collapsible>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
    </>
  )
}

const GROUP_LABEL_CLASS = 'text-sm font-extrabold tracking-tight text-sidebar-foreground'

const SUBGROUP_LABEL_CLASS =
  'px-2 pt-2.5 pb-0.5 text-xs font-semibold text-muted-foreground first:pt-1 group-data-[collapsible=icon]:hidden'

/** A section's home screen — always its first link, never inside a sub-group. See `groupItems`. */
const isDashboardRoute = (route: string) => route.endsWith('/dashboard')

/** Split a section's items into an ungrouped list + ordered sub-groups (by first appearance). */
function groupItems(items: MenuItem[]): {
  ungrouped: MenuItem[]
  groups: { label: string; items: MenuItem[] }[]
} {
  const ungrouped: MenuItem[] = []
  const groups: { label: string; items: MenuItem[] }[] = []
  const byLabel = new Map<string, { label: string; items: MenuItem[] }>()
  for (const item of items) {
    if (!item.groupLabel) {
      ungrouped.push(item)
      continue
    }
    let group = byLabel.get(item.groupLabel)
    if (!group) {
      group = { label: item.groupLabel, items: [] }
      byLabel.set(item.groupLabel, group)
      groups.push(group)
    }
    group.items.push(item)
  }
  // A dashboard a manifest put inside a sub-group is pulled out — it heads the section.
  for (const group of groups) {
    const dashIndex = group.items.findIndex((i) => isDashboardRoute(i.route))
    if (dashIndex !== -1) ungrouped.push(...group.items.splice(dashIndex, 1))
  }
  const dashboards = ungrouped.filter((i) => isDashboardRoute(i.route))
  return {
    ungrouped:
      dashboards.length > 0
        ? [...dashboards, ...ungrouped.filter((i) => !isDashboardRoute(i.route))]
        : ungrouped,
    // A group emptied by the hoist above must not render a bare heading.
    groups: groups.filter((g) => g.items.length > 0),
  }
}

function ItemLink({
  item,
  activeRoute,
}: {
  item: MenuItem
  /** The one route in this section that owns the current page — see `ownerRoute`. */
  activeRoute: string | undefined
}) {
  const { setOpenMobile, isMobile } = useSidebar()
  const Icon = menuIcon(item.icon, item.route)
  const active = item.route === activeRoute

  return (
    <MotionMenuItem variants={MENU_ITEM_IN}>
      <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
        <Link to={item.route} onClick={() => isMobile && setOpenMobile(false)}>
          <Icon />
          {/* `truncate` is spelled out because the sidebar's cva applies it too late. */}
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {/* The bar glides to the newly opened page's entry. */}
      {active && (
        <motion.span
          layoutId="panel-active"
          transition={SLIDE_TRANSITION}
          className="pointer-events-none absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary"
        />
      )}
    </MotionMenuItem>
  )
}
