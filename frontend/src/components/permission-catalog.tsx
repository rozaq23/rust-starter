import { useMemo, useState } from "react";
import { Lock } from "lucide-react";

import type { PermissionModule } from "@/bindings/PermissionModule";
import type { PermissionMenu } from "@/bindings/PermissionMenu";
import { SearchInput } from "@/components/search-input";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { $api } from "@/lib/api";
import { menuIcon } from "@/lib/menu-icons";
import { cn, rangeKeys } from "@/lib/utils";

/** Ticking permissions (the role editor). Without it the catalog is read-only. */
export interface PermissionSelection {
  /** Granted keys. The catalog never mutates this; it calls `onChange`. */
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  /** True for a permission shown but not grantable. */
  isLocked: (key: string) => boolean;
  /** Tooltip on a locked row. */
  lockedReason: string;
}

const keysOf = (menus: PermissionMenu[]) => menus.flatMap((m) => m.permissions.map((p) => p.key));

/** Keeps what matches `q`: a matching group or menu keeps all its permissions. */
function filterCatalog(modules: PermissionModule[], q: string): PermissionModule[] {
  if (!q) return modules;
  const hit = (...texts: string[]) => texts.some((t) => t.toLowerCase().includes(q));
  return modules
    .map((m) => ({
      ...m,
      groups: m.groups
        .map((g) => ({
          ...g,
          menus: g.menus
            .map((menu) => ({
              ...menu,
              permissions: hit(m.label, g.label, menu.label)
                ? menu.permissions
                : menu.permissions.filter((p) => hit(p.key, p.description)),
            }))
            .filter((menu) => menu.permissions.length > 0),
        }))
        .filter((g) => g.menus.length > 0),
    }))
    .filter((m) => m.groups.length > 0);
}

/**
 * The permission catalog (`GET /api/permissions`) laid out like the sidebar:
 * module tabs → a card per menu group → a heading per menu → its permissions.
 */
export function PermissionCatalog({ selection }: { selection?: PermissionSelection }) {
  const catalog = $api.useQuery("get", "/api/permissions");
  const [query, setQuery] = useState("");
  const [moduleKey, setModuleKey] = useState("");

  const modules = useMemo(
    () => filterCatalog(catalog.data ?? [], query.trim().toLowerCase()),
    [catalog.data, query],
  );
  const active = modules.find((m) => m.key === moduleKey) ?? modules[0];
  const counts = useMemo(() => {
    const menus = (catalog.data ?? []).flatMap((m) => m.groups.flatMap((g) => g.menus));
    return { menus: menus.length, permissions: keysOf(menus).length };
  }, [catalog.data]);

  const grantable = (keys: string[]) => keys.filter((k) => !selection?.isLocked(k));
  const setMany = (keys: string[], checked: boolean) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    for (const k of keys) {
      if (checked) next.add(k);
      else next.delete(k);
    }
    selection.onChange(next);
  };

  /** Tick-all box for a group or menu: checked, indeterminate or clear. */
  const tickAll = (keys: string[], label: string) => {
    if (!selection) return null;
    const held = keys.filter((k) => selection.selected.has(k)).length;
    const free = grantable(keys);
    const all = free.length > 0 && free.every((k) => selection.selected.has(k));
    return (
      <Checkbox
        aria-label={`Pilih semua ${label}`}
        checked={all ? true : held > 0 ? "indeterminate" : false}
        disabled={free.length === 0}
        onCheckedChange={(c) => setMany(free, c === true)}
      />
    );
  };
  const tally = (keys: string[]) =>
    selection ? `${keys.filter((k) => selection.selected.has(k)).length}/${keys.length}` : keys.length;

  const moduleKeys = active ? keysOf(active.groups.flatMap((g) => g.menus)) : [];
  const moduleFree = grantable(moduleKeys);
  const moduleAll = moduleFree.length > 0 && moduleFree.every((k) => selection?.selected.has(k));

  return (
    <div className="@container grid min-w-0 content-start gap-3">
      {selection && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Izin <span className="text-muted-foreground">· {selection.selected.size} dipilih</span>
          </p>
          {active && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={moduleFree.length === 0}
              onClick={() => setMany(moduleFree, !moduleAll)}
            >
              {moduleAll ? `Kosongkan ${active.label}` : `Pilih semua ${active.label}`}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          placeholder="Cari modul, menu, atau izin…"
          value={query}
          onChange={setQuery}
          className="min-w-0 flex-1"
        />
        {!selection && catalog.isSuccess && (
          <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {counts.menus} menu, {counts.permissions} izin
          </p>
        )}
      </div>

      {catalog.isLoading && (
        <div className="grid gap-2">
          {rangeKeys(6, "sk").map((k) => (
            <Skeleton key={k} className="h-8 w-full" />
          ))}
        </div>
      )}

      {catalog.isError && (
        <p className="p-4 text-center text-sm text-destructive">
          Gagal memuat katalog izin. Coba muat ulang halaman.
        </p>
      )}

      {catalog.isSuccess && !active && (
        <p className="p-4 text-center text-sm text-muted-foreground">Tidak ada izin yang cocok.</p>
      )}

      {active && (
        <TooltipProvider delayDuration={200}>
          <div className="flex flex-wrap gap-1.5">
            {modules.map((m) => {
              const on = m.key === active.key;
              return (
                <Button
                  key={m.key}
                  type="button"
                  size="sm"
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  onClick={() => setModuleKey(m.key)}
                >
                  {m.label}
                  <span className={cn("text-[10px] tabular-nums", on ? "opacity-80" : "text-muted-foreground")}>
                    {tally(keysOf(m.groups.flatMap((g) => g.menus)))}
                  </span>
                </Button>
              );
            })}
          </div>

          <div className="columns-1 gap-3 @2xl:columns-2 @5xl:columns-3">
            {active.groups.map((group) => {
              const groupKeys = keysOf(group.menus);
              return (
                <SectionCard
                  key={group.label}
                  icon={menuIcon(group.menus[0]?.icon)}
                  title={group.label}
                  action={
                    <>
                      <Badge variant="secondary" className="text-[10px] tabular-nums">
                        {tally(groupKeys)}
                      </Badge>
                      {tickAll(groupKeys, group.label)}
                    </>
                  }
                  className="mb-3 break-inside-avoid"
                  bodyClassName="p-0"
                >
                  {group.menus.map((menu) => {
                    const MenuIcon = menuIcon(menu.icon);
                    const menuKeys = keysOf([menu]);
                    return (
                      <section key={menu.key} className="border-b last:border-b-0">
                        <div className="flex items-center gap-2 bg-muted/40 px-4 py-1.5">
                          <MenuIcon className="size-3.5 shrink-0 text-muted-foreground" />
                          <h4 className="min-w-0 flex-1 truncate text-xs font-semibold">{menu.label}</h4>
                          <span className="text-[10px] text-muted-foreground tabular-nums">
                            {tally(menuKeys)}
                          </span>
                          {tickAll(menuKeys, menu.label)}
                        </div>
                        <ul className="divide-y">
                          {menu.permissions.map((p) => {
                            const text = (
                              <>
                                <span className="truncate font-mono text-xs font-normal text-primary">{p.key}</span>
                                <span className="text-[11px] font-normal text-muted-foreground">
                                  {p.description}
                                </span>
                              </>
                            );
                            if (!selection) {
                              return (
                                <li key={p.key} className="grid gap-0.5 px-4 py-1.5 leading-tight">
                                  {text}
                                </li>
                              );
                            }
                            const locked = selection.isLocked(p.key);
                            const row = (
                              <li
                                key={p.key}
                                className={cn("flex items-start gap-2 px-4 py-1.5", locked && "opacity-60")}
                              >
                                <Checkbox
                                  id={`perm-${p.key}`}
                                  checked={selection.selected.has(p.key)}
                                  disabled={locked}
                                  onCheckedChange={(c) => setMany([p.key], c === true)}
                                  className="mt-0.5"
                                />
                                <Label
                                  htmlFor={`perm-${p.key}`}
                                  className={cn(
                                    "grid min-w-0 flex-1 gap-0.5 leading-tight",
                                    locked ? "cursor-not-allowed" : "cursor-pointer",
                                  )}
                                >
                                  {text}
                                </Label>
                                {locked && <Lock className="mt-1 size-3 shrink-0 text-muted-foreground" />}
                              </li>
                            );
                            return locked ? (
                              <Tooltip key={p.key}>
                                <TooltipTrigger asChild>{row}</TooltipTrigger>
                                <TooltipContent>{selection.lockedReason}</TooltipContent>
                              </Tooltip>
                            ) : (
                              row
                            );
                          })}
                        </ul>
                      </section>
                    );
                  })}
                </SectionCard>
              );
            })}
          </div>
        </TooltipProvider>
      )}
    </div>
  );
}
