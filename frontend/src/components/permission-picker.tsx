import { useMemo, useState } from "react";
import { KeyRound, Lock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchInput } from "@/components/search-input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { deprecationNote, groupPermissionsByRail } from "@/components/permission-grouping";
import { SectionCard } from "@/components/shared/section-card";
import { $api } from "@/lib/api";
import { cn, rangeKeys } from "@/lib/utils";

/** The permission picker: one rail at a time, a card per feature, alias twins on one row. */
export function PermissionPicker(props: {
  /** Currently granted permission keys. The picker never mutates this — it calls onChange. */
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  /** True for a permission that renders visible but uncheckable. */
  isLocked: (permissionKey: string) => boolean;
  /** Tooltip text on a locked row. */
  lockedReason: string;
}) {
  const { selected, onChange, isLocked, lockedReason } = props;

  const [query, setQuery] = useState("");
  const [railKey, setRailKey] = useState("");

  const features = $api.useQuery("get", "/api/features");
  const permissions = $api.useQuery("get", "/api/permissions");
  // The menu catalogue — this is what decides the rail and menu order, exactly as the sidebar does.
  const menu = $api.useQuery("get", "/api/menu-catalog");
  const loading = features.isLoading || permissions.isLoading || menu.isLoading;
  const catalogError = features.isError || permissions.isError || menu.isError;

  const rails = useMemo(
    () =>
      groupPermissionsByRail({
        permissions: permissions.data ?? [],
        features: features.data ?? [],
        sections: menu.data?.sections ?? [],
        query,
      }),
    [permissions.data, features.data, menu.data, query],
  );

  const activeRail = rails.find((r) => r.key === railKey) ?? rails[0];
  const railGrantable = (activeRail?.items ?? []).filter((p) => !isLocked(p.key));
  const railAll = railGrantable.length > 0 && railGrantable.every((p) => selected.has(p.key));

  const setMany = (keys: string[], checked: boolean) => {
    const next = new Set(selected);
    for (const k of keys) {
      if (checked) next.add(k);
      else next.delete(k);
    }
    onChange(next);
  };

  return (
    <div className="@container grid min-w-0 content-start gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="text-sm">
          Izin <span className="text-muted-foreground">· {selected.size} dipilih</span>
          {/* bukan field */}
        </Label>
        {activeRail && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={railGrantable.length === 0}
            onClick={() => setMany(railGrantable.map((p) => p.key), !railAll)}
          >
            {railAll ? `Kosongkan ${activeRail.label}` : `Pilih semua ${activeRail.label}`}
          </Button>
        )}
      </div>

      <SearchInput placeholder="Cari fitur atau izin…" value={query} onChange={setQuery} />

      {loading && (
        <div className="grid gap-2">
          {rangeKeys(6, "sk").map((k) => (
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
        <p className="p-4 text-center text-sm text-muted-foreground">Tidak ada izin yang cocok.</p>
      )}

      {!loading && !catalogError && activeRail && (
        <TooltipProvider delayDuration={200}>
          <div className="flex flex-wrap gap-1.5">
            {rails.map((rail) => {
              const active = rail.key === activeRail.key;
              const count = rail.items.filter((p) => selected.has(p.key)).length;
              return (
                <Button
                  key={rail.key}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  aria-pressed={active}
                  onClick={() => setRailKey(rail.key)}
                >
                  {rail.label}
                  <span
                    className={cn(
                      "text-[10px] tabular-nums",
                      active ? "opacity-80" : "text-muted-foreground",
                    )}
                  >
                    {count}/{rail.items.length}
                  </span>
                </Button>
              );
            })}
          </div>

          <div className="columns-1 gap-3 @2xl:columns-2 @5xl:columns-3">
            {activeRail.groups.map((group) => {
              const grantable = group.items.filter((p) => !isLocked(p.key));
              const selectedCount = group.items.filter((p) => selected.has(p.key)).length;
              const allSelected =
                grantable.length > 0 && grantable.every((p) => selected.has(p.key));
              return (
                <SectionCard
                  key={group.key}
                  icon={KeyRound}
                  title={group.label}
                  action={
                    <>
                      <Badge variant="secondary" className="text-[10px] tabular-nums">
                        {selectedCount}/{group.items.length}
                      </Badge>
                      <Checkbox
                        aria-label={`Pilih semua ${group.label}`}
                        checked={allSelected ? true : selectedCount > 0 ? "indeterminate" : false}
                        disabled={grantable.length === 0}
                        onCheckedChange={(c) => setMany(grantable.map((p) => p.key), c === true)}
                      />
                    </>
                  }
                  className="mb-3 break-inside-avoid"
                  bodyClassName="p-0"
                >
                  <ul className="divide-y">
                    {group.rows.map((row) => {
                      const grantableKeys = row.keys.filter((k) => !isLocked(k));
                      const locked = grantableKeys.length === 0;
                      const held = row.keys.filter((k) => selected.has(k)).length;
                      const twins = row.keys.filter((k) => k !== row.key);
                      const item = (
                        <li
                          key={row.key}
                          className={cn(
                            "flex items-start gap-2 px-4 py-1.5",
                            (locked || row.deprecated) && "opacity-60",
                            row.deprecated && "bg-muted/40",
                          )}
                        >
                          <Checkbox
                            id={`perm-${row.key}`}
                            checked={held === row.keys.length ? true : held > 0 ? "indeterminate" : false}
                            disabled={locked}
                            onCheckedChange={(c) => setMany(grantableKeys, c === true)}
                            className="mt-0.5"
                          />
                          <Label
                            htmlFor={`perm-${row.key}`}
                            className={cn(
                              "grid min-w-0 flex-1 gap-0.5 leading-tight",
                              locked ? "cursor-not-allowed" : "cursor-pointer",
                            )}
                          >
                            <span
                              className={cn(
                                "truncate font-mono text-xs font-normal",
                                row.deprecated ? "text-muted-foreground line-through" : "text-primary",
                              )}
                            >
                              {row.key}
                            </span>
                            {twins.length > 0 && (
                              <span className="truncate font-mono text-[10px] font-normal text-muted-foreground">
                                sama dengan {twins.join(", ")}
                              </span>
                            )}
                            {row.deprecated && (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                {deprecationNote(row)}
                              </span>
                            )}
                            {row.description && (
                              <span className="text-[11px] font-normal text-muted-foreground">
                                {row.description}
                              </span>
                            )}
                            {/* selalu terisi */}
                          </Label>
                          {locked && <Lock className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />}
                        </li>
                      );
                      return locked ? (
                        <Tooltip key={row.key}>
                          <TooltipTrigger asChild>{item}</TooltipTrigger>
                          <TooltipContent>{lockedReason}</TooltipContent>
                        </Tooltip>
                      ) : (
                        item
                      );
                    })}
                  </ul>
                </SectionCard>
              );
            })}
          </div>
        </TooltipProvider>
      )}
    </div>
  );
}
