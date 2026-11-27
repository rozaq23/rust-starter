import { Link, useLocation } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { SearchInput } from '@/components/search-input'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ownerRoute, useActivePanelSectionKey } from '@/hooks/use-active-panel-section'
import { useMenu } from '@/hooks/use-menu'
import { useOpenMenuGroups } from '@/hooks/use-open-menu-groups'
import { menuIcon, sectionIcon } from '@/lib/menu-icons'
import { nestMenuGroups, nestedGroupIcon, nestedGroupItems } from '@/lib/menu-subgroups'
import { cn } from '@/lib/utils'

import type { MenuItem, MenuSection } from '@/hooks/use-menu'

/** "Semua Menu" for phones — two levels, mirroring the desktop rail → panel. */
export function MobileMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { sections } = useMenu()
  const activeSectionKey = useActivePanelSectionKey()
  // `undefined` = not chosen yet, so the current page's section opens first; `null` = the section list.
  const [chosenKey, setChosenKey] = useState<string | null>()
  const openKey = chosenKey === undefined ? (activeSectionKey ?? null) : chosenKey
  const [query, setQuery] = useState('')

  const trimmed = query.trim().toLowerCase()
  if (trimmed.length > 0) {
    const hits = sections.flatMap((section) =>
      section.items
        .filter((item) => item.label.toLowerCase().includes(trimmed))
        .map((item) => ({ item, sectionLabel: section.label })),
    )
    return (
      <div className="flex h-full flex-col">
        <MenuSearch value={query} onChange={setQuery} />
        <ScrollArea className="min-h-0 flex-1">
          <div className="p-2">
            {hits.length === 0 ? (
              <p className="p-4 text-center text-sm text-muted-foreground">Menu tidak ditemukan.</p>
            ) : (
              hits.map(({ item, sectionLabel }) => (
                <ItemRow key={item.route} item={item} caption={sectionLabel} onNavigate={onNavigate} />
              ))
            )}
          </div>
        </ScrollArea>
      </div>
    )
  }

  const open = sections.find((section) => section.key === openKey)

  if (open) {
    return (
      <div className="flex h-full flex-col">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setChosenKey(null)}
          className="h-auto justify-start rounded-none border-b px-3 py-3 font-semibold motion-safe:hover:scale-100 motion-safe:active:scale-100"
        >
          <ChevronLeft />
          <span className="truncate">{open.label}</span>
        </Button>
        <ScrollArea className="min-h-0 flex-1">
          <div className="p-2">
            <SectionBody sectionKey={open.key} items={open.items} onNavigate={onNavigate} />
          </div>
        </ScrollArea>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <MenuSearch value={query} onChange={setQuery} />
      <ScrollArea className="min-h-0 flex-1">
        <div className="p-2">
          {sections.map((section) => (
            <SectionRow key={section.key} section={section} onOpen={() => setChosenKey(section.key)} />
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}

function MenuSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative border-b p-2">
      <SearchInput
        value={value}
        onChange={onChange}
        placeholder="Cari menu…"
        inputClassName="h-9"
        aria-label="Cari menu"
      />
    </div>
  )
}

function SectionRow({ section, onOpen }: { section: MenuSection; onOpen: () => void }) {
  const Icon = sectionIcon(section.key)
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onOpen}
      className="h-auto w-full justify-start gap-3 rounded-lg px-3 py-2.5 motion-safe:hover:scale-100 motion-safe:active:scale-100"
    >
      <Icon className="size-5 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-left">{section.label}</span>
      <span className="text-xs font-normal text-muted-foreground tabular-nums">{section.items.length}</span>
      <ChevronRight className="text-muted-foreground" />
    </Button>
  )
}

/** Section contents: ungrouped items, then one collapsible per `groupLabel`. */
function SectionBody({
  sectionKey,
  items,
  onNavigate,
}: {
  sectionKey: string
  items: MenuItem[]
  onNavigate?: () => void
}) {
  const [openGroups, toggleGroup] = useOpenMenuGroups()
  const { pathname } = useLocation()
  const activeRoute = ownerRoute(items.map((i) => i.route), pathname) ?? null
  const ungrouped = items.filter((i) => !i.groupLabel)
  const groups: { label: string; items: MenuItem[] }[] = []
  const byLabel = new Map<string, { label: string; items: MenuItem[] }>()
  for (const item of items) {
    if (!item.groupLabel) continue
    let group = byLabel.get(item.groupLabel)
    if (!group) {
      group = { label: item.groupLabel, items: [] }
      byLabel.set(item.groupLabel, group)
      groups.push(group)
    }
    group.items.push(item)
  }

  return (
    <>
      {ungrouped.map((item) => (
        <ItemRow key={item.route} item={item} active={item.route === activeRoute} onNavigate={onNavigate} />
      ))}
      {nestMenuGroups(groups).map((group) => {
        const id = `${sectionKey}:${group.label}`
        const allItems = nestedGroupItems(group)
        const isOpen = allItems.some((i) => i.route === activeRoute) || openGroups.includes(id)
        const Icon = menuIcon(nestedGroupIcon(group), allItems[0].route)
        return (
          <Collapsible
            key={group.label}
            className="group/collapsible"
            open={isOpen}
            onOpenChange={(open) => toggleGroup(id, open)}
          >
            <CollapsibleTrigger className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-accent">
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-sm">{group.label}</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/collapsible:rotate-90" />
            </CollapsibleTrigger>
            <CollapsibleContent className="ml-5 border-l pl-2">
              {group.subgroups.map((sub) => (
                <div key={sub.label ?? ''}>
                  {sub.label && (
                    <p className="px-3 pt-2 pb-0.5 text-xs font-semibold text-muted-foreground">
                      {sub.label}
                    </p>
                  )}
                  {sub.items.map((item) => (
                    <ItemRow
                      key={item.route}
                      item={item}
                      active={item.route === activeRoute}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )
      })}
    </>
  )
}

function ItemRow({
  item,
  caption,
  active = false,
  onNavigate,
}: {
  item: MenuItem
  active?: boolean
  /** Section name, shown only in search results where the row has left its section behind. */
  caption?: string
  onNavigate?: () => void
}) {
  const Icon = menuIcon(item.icon, item.route)
  return (
    <Link
      to={item.route}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-accent',
        active && 'bg-primary/10 hover:bg-primary/15',
      )}
    >
      <Icon className={cn('size-4 shrink-0 text-muted-foreground', active && 'text-primary')} />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm', active && 'font-semibold text-primary')}>
          {item.label}
        </span>
        {caption && <span className="block truncate text-[11px] text-muted-foreground">{caption}</span>}
      </span>
    </Link>
  )
}
