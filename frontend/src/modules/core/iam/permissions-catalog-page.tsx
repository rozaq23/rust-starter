import { KeyRound } from 'lucide-react'
import { useMemo, useState } from 'react'

import { PageContainer } from '@/components/layout/page-container'
import { deprecationNote, groupPermissionsByRail } from '@/components/permission-grouping'
import { SectionCard } from '@/components/shared/section-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/search-input'
import { Skeleton } from '@/components/ui/skeleton'
import { $api } from '@/lib/api'
import { cn, rangeKeys } from '@/lib/utils'

/** The RBAC permission catalogue, read-only: Rail → feature → permission row. */
export function PermissionsCatalogPage() {
  const features = $api.useQuery('get', '/api/features')
  const permissions = $api.useQuery('get', '/api/permissions')
  const [query, setQuery] = useState('')
  const [railKey, setRailKey] = useState('')

  const menu = $api.useQuery('get', '/api/menu-catalog')

  const rails = useMemo(
    () =>
      groupPermissionsByRail({
        permissions: permissions.data ?? [],
        features: features.data ?? [],
        sections: menu.data?.sections ?? [],
        query,
      }),
    [features.data, permissions.data, menu.data, query],
  )

  const totals = useMemo(
    () => ({
      railCount: rails.length,
      featureCount: rails.reduce((sum, r) => sum + r.groups.length, 0),
      permissionCount: rails.reduce((sum, r) => sum + r.items.length, 0),
    }),
    [rails],
  )

  const loading = features.isLoading || permissions.isLoading || menu.isLoading
  const catalogError = features.isError || permissions.isError || menu.isError

  const activeRail = rails.find((r) => r.key === railKey) ?? rails[0]

  return (
    <PageContainer
      pageTitle="Daftar Permission"
      pageDescription="Katalog seluruh izin yang terdaftar di sistem, dikelompokkan per rail sidebar lalu per fitur."
      backTo="/core/roles"
      backTitle="Kembali ke Peran"
    >
      <div className="grid min-w-0 content-start gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            placeholder="Cari fitur atau izin…"
            value={query}
            onChange={setQuery}
            className="min-w-0 flex-1"
          />
          {!loading && !catalogError && (
            <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {totals.railCount} rail · {totals.featureCount} fitur · {totals.permissionCount} izin
            </p>
          )}
        </div>

        {loading && (
          <div className="grid gap-2">
            {rangeKeys(6, 'sk').map((k) => (
              <Skeleton key={k} className="h-8 w-full" />
            ))}
          </div>
        )}

        {!loading && catalogError && (
          <p className="p-4 text-center text-sm text-destructive">
            Gagal memuat katalog izin. Coba muat ulang halaman.
          </p>
        )}

        {!loading && !catalogError && !activeRail && (
          <p className="p-4 text-center text-sm text-muted-foreground">
            Tidak ada izin yang cocok.
          </p>
        )}

        {!loading && !catalogError && activeRail && (
          <div className="grid min-w-0 gap-3">
            <div className="flex flex-wrap gap-1.5">
              {rails.map((rail) => {
                const active = rail.key === activeRail.key
                return (
                  <Button
                    key={rail.key}
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    aria-pressed={active}
                    onClick={() => setRailKey(rail.key)}
                  >
                    {rail.label}
                    <span
                      className={cn(
                        'text-[10px] tabular-nums',
                        active ? 'opacity-80' : 'text-muted-foreground',
                      )}
                    >
                      {rail.items.length}
                    </span>
                  </Button>
                )
              })}
            </div>

            <div className="columns-1 gap-3 md:columns-2 xl:columns-3">
              {activeRail.groups.map((group) => (
                <SectionCard
                  key={group.key}
                  icon={KeyRound}
                  title={group.label}
                  action={
                    <Badge variant="secondary" className="text-[10px] tabular-nums">
                      {group.items.length}
                    </Badge>
                  }
                  className="mb-3 break-inside-avoid"
                  bodyClassName="p-0"
                >
                  <ul className="divide-y">
                    {group.rows.map((row) => (
                      <li
                        key={row.key}
                        className={cn(
                          'grid gap-0.5 px-4 py-1.5 leading-tight',
                          row.deprecated && 'bg-muted/40 opacity-60',
                        )}
                      >
                        <span
                          className={cn(
                            'truncate font-mono text-xs',
                            row.deprecated ? 'text-muted-foreground line-through' : 'text-primary',
                          )}
                        >
                          {row.key}
                        </span>
                        {row.keys.length > 1 && (
                          <span className="truncate font-mono text-[10px] text-muted-foreground">
                            sama dengan {row.keys.filter((k) => k !== row.key).join(', ')}
                          </span>
                        )}
                        {row.deprecated && (
                          <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            {deprecationNote(row)}
                          </span>
                        )}
                        {row.description && (
                          <span className="text-[11px] text-muted-foreground">{row.description}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              ))}
            </div>
          </div>
        )}
      </div>
    </PageContainer>
  )
}
