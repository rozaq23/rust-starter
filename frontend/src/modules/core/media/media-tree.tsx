import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Folder, ImageIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { nameOf, parentOf } from "./media-details";

/** Drag handlers that make an element a place to drop dragged items into `path`. */
export type DropProps = (path: string) => Pick<React.DOMAttributes<HTMLElement>, "onDragOver" | "onDragLeave" | "onDrop">;

/** Every folder above `path`, from the top. */
const ancestors = (path: string) => {
  const out = ["/"];
  for (let p = parentOf(path); p !== "/"; p = parentOf(p)) out.splice(1, 0, p);
  return out;
};

/** The folder tree beside the files: click to open, drop items on a folder to move them there. */
export function FolderTree({
  folders,
  current,
  onOpen,
  dropProps,
  dropOn,
}: {
  folders: string[];
  current: string;
  onOpen: (path: string) => void;
  dropProps?: DropProps;
  dropOn?: string | null;
}) {
  const children = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const path of folders) map.set(parentOf(path), [...(map.get(parentOf(path)) ?? []), path]);
    for (const list of map.values()) list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return map;
  }, [folders]);
  const [open, setOpen] = useState(() => new Set(ancestors(current)));
  // Opening a folder elsewhere (a tile, the breadcrumb) unfolds the tree down to it.
  useEffect(() => setOpen((s) => new Set([...s, ...ancestors(current)])), [current]);

  const toggle = (path: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (!next.delete(path)) next.add(path);
      return next;
    });

  function node(path: string, depth: number): React.ReactNode {
    const kids = children.get(path) ?? [];
    const isOpen = open.has(path);
    const Icon = path === "/" ? ImageIcon : Folder;
    return (
      <li key={path}>
        <div className="flex items-center gap-0.5" style={{ paddingLeft: depth * 12 }}>
          {kids.length ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-6 shrink-0"
              aria-label={isOpen ? "Tutup" : "Buka"}
              onClick={() => toggle(path)}
            >
              <ChevronRight className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
            </Button>
          ) : (
            <span className="size-6 shrink-0" />
          )}
          <Button
            variant="ghost"
            size="sm"
            title={path}
            onClick={() => onOpen(path)}
            {...dropProps?.(path)}
            className={cn(
              "h-7 min-w-0 flex-1 justify-start gap-2 px-1.5 font-normal",
              path === current && "bg-accent font-medium",
              dropOn === path && "ring-2 ring-primary",
            )}
          >
            <Icon className={cn("size-4 shrink-0", path !== "/" && "fill-primary/20 text-primary")} />
            <span className="truncate">{path === "/" ? "Media" : nameOf(path)}</span>
          </Button>
        </div>
        {isOpen && kids.length > 0 && <ul>{kids.map((kid) => node(kid, depth + 1))}</ul>}
      </li>
    );
  }

  return <ul className="p-2">{node("/", 0)}</ul>;
}
