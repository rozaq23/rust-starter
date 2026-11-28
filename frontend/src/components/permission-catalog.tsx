import { useMemo, useState } from "react";
import { Lock } from "lucide-react";

import type { PermissionMenu } from "@/bindings/PermissionMenu";
import type { PermissionModule } from "@/bindings/PermissionModule";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { $api } from "@/lib/api";
import { menuIcon, sectionIcon } from "@/lib/menu-icons";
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
const menusOf = (module: PermissionModule) => module.groups.flatMap((g) => g.menus);

/** Keeps what matches `q`: a matching module, group or menu keeps all its permissions. */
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
 * The permission catalog (`GET /api/internal/permissions`) laid out like the app's own navigation:
 * a rail of modules, a panel of menu groups and menus, and the picked menu's permissions.
 */
export function PermissionCatalog({ selection }: { selection?: PermissionSelection }) {
  const catalog = $api.useQuery("get", "/api/internal/permissions");
  const [query, setQuery] = useState("");
  const [moduleKey, setModuleKey] = useState("");
  const [menuKey, setMenuKey] = useState("");

  const modules = useMemo(
    () => filterCatalog(catalog.data ?? [], query.trim().toLowerCase()),
    [catalog.data, query],
  );
  const active = modules.find((m) => m.key === moduleKey) ?? modules[0];
  const menu = active && (menusOf(active).find((m) => m.key === menuKey) ?? menusOf(active)[0]);
  const counts = useMemo(() => {
    const menus = (catalog.data ?? []).flatMap(menusOf);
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

  const MenuIcon = menuIcon(menu?.icon);
  const moduleFree = active ? grantable(keysOf(menusOf(active))) : [];
  const moduleAll = moduleFree.length > 0 && moduleFree.every((k) => selection?.selected.has(k));

  return (
    <div className="@container grid min-w-0 content-start gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          placeholder="Cari modul, menu, atau izin…"
          value={query}
          onChange={setQuery}
          className="min-w-0 flex-1"
        />
        <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {selection
            ? `${selection.selected.size} izin dipilih`
            : catalog.isSuccess && `${counts.menus} menu, ${counts.permissions} izin`}
        </p>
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

      {active && menu && (
        <TooltipProvider delayDuration={200}>
          <div className="grid min-w-0 overflow-hidden rounded-lg border bg-card shadow-(--shadow-card) @2xl:grid-cols-[auto_15.5rem_minmax(0,1fr)]">
            {/* Rail: one icon per module, as in the app's sidebar. */}
            <nav aria-label="Modul" className="flex gap-1 bg-rail p-2 @2xl:flex-col">
              {modules.map((m) => {
                const Icon = sectionIcon(m.key);
                const on = m.key === active.key;
                return (
                  <Tooltip key={m.key}>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={m.label}
                        aria-pressed={on}
                        onClick={() => setModuleKey(m.key)}
                        className={cn(
                          "size-8 rounded-lg",
                          on
                            ? "bg-rail-active text-rail-active-foreground hover:bg-rail-active hover:text-rail-active-foreground"
                            : "text-rail-foreground/75 hover:bg-white/10 hover:text-white",
                        )}
                      >
                        <Icon />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">{m.label}</TooltipContent>
                  </Tooltip>
                );
              })}
            </nav>

            {/* Panel: the module's menu groups and menus. */}
            <nav aria-label={`Menu ${active.label}`} className="min-w-0 border-b p-2 @2xl:border-r @2xl:border-b-0">
              <div className="flex items-center gap-2 px-2 pt-1 pb-2">
                <h3 className="min-w-0 flex-1 truncate text-sm font-extrabold tracking-tight">{active.label}</h3>
                {selection && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    disabled={moduleFree.length === 0}
                    onClick={() => setMany(moduleFree, !moduleAll)}
                  >
                    {moduleAll ? "Kosongkan" : "Pilih semua"}
                  </Button>
                )}
              </div>
              {active.groups.map((group) => {
                const GroupIcon = menuIcon(group.menus[0]?.icon);
                const groupKeys = keysOf(group.menus);
                return (
                  <div key={group.label} className="pb-2">
                    <div className="flex items-center gap-2 px-2 py-1.5">
                      <GroupIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{group.label}</span>
                      <span className="text-[10px] text-muted-foreground tabular-nums">{tally(groupKeys)}</span>
                      {tickAll(groupKeys, group.label)}
                    </div>
                    <ul className="ml-4 grid gap-0.5 border-l pl-2">
                      {group.menus.map((m) => {
                        const Icon = menuIcon(m.icon);
                        const on = m.key === menu.key;
                        return (
                          <li key={m.key} className="relative">
                            {on && (
                              <span className="pointer-events-none absolute inset-y-1.5 -left-2.5 w-0.5 rounded-(--radius-pill) bg-primary" />
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-current={on ? "true" : undefined}
                              onClick={() => setMenuKey(m.key)}
                              className={cn(
                                "h-auto w-full justify-start gap-2 px-2 py-1.5 font-normal",
                                on && "bg-accent text-accent-foreground",
                              )}
                            >
                              <Icon className="size-4 shrink-0" />
                              <span className="min-w-0 flex-1 truncate text-left">{m.label}</span>
                              <span className="text-[10px] text-muted-foreground tabular-nums">
                                {tally(keysOf([m]))}
                              </span>
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </nav>

            {/* The picked menu's permissions. */}
            <section className="min-w-0">
              <div className="flex min-h-12 items-center gap-2 border-b px-4 py-2">
                <MenuIcon className="size-4 shrink-0 text-primary" />
                <h3 className="text-[0.9375rem] font-bold tracking-tight">{menu.label}</h3>
                <code className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{menu.key}.*</code>
                <span className="text-xs text-muted-foreground tabular-nums">{tally(keysOf([menu]))}</span>
                {tickAll(keysOf([menu]), menu.label)}
              </div>
              <ul className="divide-y">
                {menu.permissions.map((p) => {
                  const text = (
                    <>
                      <span className="truncate font-mono text-xs font-normal text-primary">{p.key}</span>
                      <span className="text-xs font-normal text-muted-foreground">{p.description}</span>
                    </>
                  );
                  if (!selection) {
                    return (
                      <li key={p.key} className="grid gap-0.5 px-4 py-2.5 leading-tight">
                        {text}
                      </li>
                    );
                  }
                  const locked = selection.isLocked(p.key);
                  const row = (
                    <li
                      key={p.key}
                      className={cn("flex items-start gap-3 px-4 py-2.5", locked && "opacity-60")}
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
          </div>
        </TooltipProvider>
      )}
    </div>
  );
}
