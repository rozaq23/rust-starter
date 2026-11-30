import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  FolderInput,
  FolderOpen,
  FolderPlus,
  ImageIcon,
  Info,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Scissors,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { submitHandler, useAppForm } from "@/components/form";
import { EmptyState } from "@/components/shared/empty-state";
import { SelectionBar } from "@/components/shared/selection-bar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { $api, apiClient } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/clock";
import { PERMISSIONS } from "@/lib/rbac";
import { cn, rangeKeys } from "@/lib/utils";

import {
  contentsText,
  copyLink,
  EntryIcon,
  folderName,
  folderStats,
  itemsText,
  MediaDetails,
  nameOf,
  parentOf,
  sizeText,
  type Entry,
} from "./media-details";
import { FolderPicker, type Picker } from "./media-folder-picker";
import { FolderTree, type DropProps } from "./media-tree";
import { MediaViewer } from "./media-viewer";

/** Same list as the server (`ALLOWED` in src/models/medias.rs); the server is the one that enforces it. */
const ACCEPT = ".jpg,.jpeg,.png,.webp,.gif,.pdf,.csv,.txt,.zip,.docx,.xlsx,.pptx";
/** Items dragged inside Media carry this type, so they are told apart from files dragged in from the computer. */
const MOVE_TYPE = "application/x-media-paths";
const VIEW_KEY = "media-view";

const errorText = (e: unknown) => (e instanceof ApiClientError ? e.userMessage : "Aksi gagal. Coba lagi.");
const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name, undefined, { numeric: true });

type Clipboard = { mode: "copy" | "cut"; paths: string[] };
type Prompt = { kind: "folder" } | { kind: "rename"; entry: Entry };
type View = "grid" | "list";
type Sort = { key: "name" | "size" | "date"; desc: boolean };


// Reading `localStorage` throws when site data is blocked; the grid is the default then.
function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

/** Media library as a file manager: folders, copy/cut/paste, drag to move, rename, delete, upload, details. */
export function MediaPage({ folder, onOpenFolder }: { folder: string; onOpenFolder: (path: string) => void }) {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canEdit = can(PERMISSIONS.CORE_MEDIA_CREATE);
  const canDelete = can(PERMISSIONS.CORE_MEDIA_DELETE);
  const tree = $api.useQuery("get", "/api/internal/media/tree");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>(savedView);
  const [sort, setSort] = useState<Sort>({ key: "name", desc: false });
  const [selected, setSelected] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<Clipboard | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [toDelete, setToDelete] = useState<string[] | null>(null);
  const [uploading, setUploading] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dragged, setDragged] = useState<string[] | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const all = useMemo<Entry[]>(
    () => [
      ...(tree.data?.folders ?? []).map((f) => ({ path: f.path, name: nameOf(f.path), date: f.createdAt })),
      ...(tree.data?.files ?? []).map((m) => ({ path: m.path, name: m.name, date: m.createdAt, file: m })),
    ],
    [tree.data],
  );
  const folders = useMemo(() => (tree.data?.folders ?? []).map((f) => f.path), [tree.data]);
  const stats = useMemo(() => folderStats(all), [all]);
  const query = search.trim().toLowerCase();
  // Folders first, then files, each in the chosen order; a search looks through every folder.
  const shown = useMemo(() => {
    const hits = all.filter((e) => (query ? e.name.toLowerCase().includes(query) : parentOf(e.path) === folder));
    // A folder's size is everything inside it.
    const size = (e: Entry) => e.file?.sizeBytes ?? stats.get(e.path)?.bytes ?? 0;
    const compare = {
      name: byName,
      size: (a: Entry, b: Entry) => size(a) - size(b) || byName(a, b),
      date: (a: Entry, b: Entry) => Date.parse(a.date) - Date.parse(b.date) || byName(a, b),
    }[sort.key];
    const order = (a: Entry, b: Entry) => compare(a, b) * (sort.desc ? -1 : 1);
    return [...hits.filter((e) => !e.file).sort(order), ...hits.filter((e) => e.file).sort(order)];
  }, [all, folder, query, sort, stats]);
  const picked = shown.filter((e) => selected.includes(e.path));

  // A new folder starts with nothing selected; an unknown folder (deleted, renamed) falls back to the top.
  useEffect(() => setSelected([]), [folder, query]);
  useEffect(() => {
    if (tree.data && folder !== "/" && !tree.data.folders.some((f) => f.path === folder)) onOpenFolder("/");
  }, [tree.data, folder, onOpenFolder]);
  // What was copied may since have been deleted, moved or renamed.
  useEffect(() => {
    const exists = new Set(all.map((e) => e.path));
    setClipboard((c) => {
      const paths = c?.paths.filter((p) => exists.has(p)) ?? [];
      return c && paths.length ? { ...c, paths } : null;
    });
  }, [all]);

  /** Every change goes to the server, then the tree reloads: the server decides final names. */
  async function act(request: Promise<{ error?: unknown }>, done?: string) {
    try {
      const { error } = await request;
      if (error) throw error;
      if (done) toast.success(done);
    } catch (e) {
      toast.error(errorText(e));
    }
    await queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/media/tree"] });
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/media"] });
  }

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!canEdit || !list.length) return;
    setUploading(list.length);
    for (const file of list) {
      const body = new FormData();
      body.append("folder", folder);
      body.append("file", file);
      const { error } = await apiClient.POST("/api/internal/media", { body });
      if (error) toast.error(`${file.name}: ${errorText(error)}`);
      setUploading((n) => n - 1);
    }
    if (fileInput.current) fileInput.current.value = "";
    await act(Promise.resolve({}), list.length > 1 ? `${list.length} file diunggah.` : undefined);
  }

  function paste(target: string) {
    if (!clipboard || !canEdit) return;
    const { mode, paths } = clipboard;
    if (mode === "cut") setClipboard(null);
    void act(apiClient.POST(mode === "cut" ? "/api/internal/media/move" : "/api/internal/media/copy", { body: { paths, target } }));
  }

  function open(entry: Entry) {
    if (entry.file) setViewing(entry.path);
    else {
      setSearch("");
      onOpenFolder(entry.path);
    }
  }

  function select(entry: Entry, e: React.MouseEvent) {
    if (e.ctrlKey || e.metaKey) {
      toggle(entry.path);
    } else if (e.shiftKey && selected.length) {
      const from = shown.findIndex((x) => x.path === selected[selected.length - 1]);
      const to = shown.findIndex((x) => x.path === entry.path);
      setSelected(shown.slice(Math.min(from, to), Math.max(from, to) + 1).map((x) => x.path));
    } else setSelected([entry.path]);
  }

  // A drop is allowed where it changes something: not where everything already is, not into a dragged folder.
  const canDropOn = (target: string) =>
    !!dragged &&
    dragged.some((p) => parentOf(p) !== target) &&
    !dragged.some((p) => target === p || target.startsWith(`${p}/`));

  const dropProps: DropProps = (target) => ({
    onDragOver: (e) => {
      if (!canDropOn(target)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      setDropOn(target);
    },
    onDragLeave: () => setDropOn((t) => (t === target ? null : t)),
    onDrop: (e) => {
      if (!dragged || !canDropOn(target)) return;
      e.preventDefault();
      e.stopPropagation();
      const paths = dragged;
      setDragged(null);
      setDropOn(null);
      setSelected([]);
      void act(
        apiClient.POST("/api/internal/media/move", { body: { paths, target } }),
        `${itemsText(paths)} dipindah ke ${folderName(target)}.`,
      );
    },
  });

  const paths = picked.map((e) => e.path);
  const cut = (p: string[]) => canEdit && p.length && setClipboard({ mode: "cut", paths: p });
  const copy = (p: string[]) => canEdit && p.length && setClipboard({ mode: "copy", paths: p });
  const remove = (p: string[]) => canDelete && p.length && setToDelete(p);
  const rename = (e?: Entry) => canEdit && e && setPrompt({ kind: "rename", entry: e });
  const pick = (mode: Picker["mode"], p: string[]) => canEdit && p.length && setPicker({ mode, paths: p });
  const toggle = (path: string) => setSelected((s) => (s.includes(path) ? s.filter((p) => p !== path) : [...s, path]));
  const pickedFiles = picked.filter((e) => e.file);

  /** Moves or copies the items into the folder chosen in "Pindahkan ke…" / "Salin ke…". */
  function sendTo(target: string) {
    if (!picker) return;
    const { mode, paths: p } = picker;
    setPicker(null);
    setSelected([]);
    void act(
      apiClient.POST(mode === "move" ? "/api/internal/media/move" : "/api/internal/media/copy", { body: { paths: p, target } }),
      `${itemsText(p)} ${mode === "move" ? "dipindah" : "disalin"} ke ${folderName(target)}.`,
    );
  }

  /** One download per file; the browser may ask once to allow several. */
  function downloadAll(files: Entry[]) {
    files.forEach((e, i) =>
      window.setTimeout(() => {
        const a = document.createElement("a");
        a.href = `${e.file?.url}?download=1`;
        a.click();
      }, i * 400),
    );
    if (files.length > 1) toast.info(`Mengunduh ${files.length} file. Izinkan jika browser meminta.`);
  }

  function chooseView(v: View) {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Site data blocked: the choice lasts until the page is left.
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    const run: Record<string, () => unknown> = {
      ...(mod
        ? { a: () => setSelected(shown.map((x) => x.path)), c: () => copy(paths), x: () => cut(paths), v: () => paste(folder) }
        : {}),
      delete: () => remove(paths),
      f2: () => picked.length === 1 && rename(picked[0]),
      enter: () => picked.length === 1 && open(picked[0]),
      escape: () => setSelected([]),
    };
    if (!run[k]) return;
    e.preventDefault();
    run[k]();
  }

  const crumbs = folder === "/" ? [] : folder.slice(1).split("/");
  const detailsProps = { selected: picked, shown, folder, searching: !!query, stats };
  // Under a folder's name: what it holds and how big that is.
  const folderText = (path: string) => {
    const s = stats.get(path);
    return s && (s.files || s.folders) ? `${contentsText(s)} · ${sizeText(s.bytes)}` : "Kosong";
  };
  const crumbButton = (path: string, label: string) => (
    <BreadcrumbLink asChild>
      <Button
        variant="link"
        className={cn("h-auto p-0 text-inherit", dropOn === path && "rounded-sm ring-2 ring-primary ring-offset-2")}
        onClick={() => onOpenFolder(path)}
        {...dropProps(path)}
      >
        {label}
      </Button>
    </BreadcrumbLink>
  );

  const sortButton = (key: Sort["key"], label: string, className?: string) => (
    <Button
      variant="ghost"
      size="sm"
      className={cn("h-7 gap-1 px-1 text-xs font-medium text-muted-foreground", className)}
      onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : false }))}
    >
      {label}
      {sort.key === key && (sort.desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
    </Button>
  );

  function thumb(entry: Entry, small: boolean) {
    return entry.file?.isImage ? (
      <img src={`${entry.file.url}?w=320`} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
    ) : (
      <EntryIcon
        entry={entry}
        className={cn(small ? "size-5" : "size-10", entry.file ? "text-muted-foreground" : "fill-primary/20 text-primary")}
      />
    );
  }

  return (
    // Fills the space between the header and the footer (bottom nav on phones).
    <div className="flex h-[calc(100svh-var(--header-height)-5rem)] min-h-[28rem] flex-col md:h-[calc(100svh-var(--header-height)-4rem-1px)]">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 md:px-6">
        <Breadcrumb className="mr-auto min-w-0">
          <BreadcrumbList>
            <BreadcrumbItem>{crumbs.length ? crumbButton("/", "Media") : <BreadcrumbPage>Media</BreadcrumbPage>}</BreadcrumbItem>
            {crumbs.map((name, i) => {
              const path = `/${crumbs.slice(0, i + 1).join("/")}`;
              return (
                <Fragment key={path}>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    {i === crumbs.length - 1 ? <BreadcrumbPage>{name}</BreadcrumbPage> : crumbButton(path, name)}
                  </BreadcrumbItem>
                </Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
        <Input
          className="h-9 w-full sm:w-56"
          placeholder="Cari di semua folder…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex rounded-md border">
          <Button
            variant={view === "grid" ? "secondary" : "ghost"}
            size="icon"
            className="size-8"
            title="Ikon"
            aria-pressed={view === "grid"}
            onClick={() => chooseView("grid")}
          >
            <LayoutGrid className="size-4" />
          </Button>
          <Button
            variant={view === "list" ? "secondary" : "ghost"}
            size="icon"
            className="size-8"
            title="Daftar"
            aria-pressed={view === "list"}
            onClick={() => chooseView("list")}
          >
            <List className="size-4" />
          </Button>
        </div>
        <Button variant="outline" size="icon" className="size-9 lg:hidden" title="Detail" onClick={() => setDetailsOpen(true)}>
          <Info className="size-4" />
        </Button>
        {canEdit && (
          <>
            {clipboard && (
              <Button variant="outline" size="sm" onClick={() => paste(folder)}>
                <ClipboardPaste className="mr-2 size-4" /> Tempel {clipboard.paths.length}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setPrompt({ kind: "folder" })}>
              <FolderPlus className="mr-2 size-4" /> Folder baru
            </Button>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => e.target.files && void upload(e.target.files)}
            />
            <Button size="sm" onClick={() => fileInput.current?.click()} disabled={uploading > 0}>
              <Upload className="mr-2 size-4" />
              {uploading > 0 ? `Mengunggah ${uploading}…` : "Unggah"}
            </Button>
          </>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <nav aria-label="Folder" className="hidden w-60 shrink-0 overflow-y-auto border-r xl:block">
          <FolderTree folders={folders} current={folder} onOpen={onOpenFolder} dropProps={dropProps} dropOn={dropOn} />
        </nav>

        <div className="relative flex min-w-0 flex-1">
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <div
                tabIndex={-1}
                onKeyDown={onKeyDown}
                onClick={(e) => e.target === e.currentTarget && setSelected([])}
                onDragOver={(e) => {
                  if (!canEdit || !e.dataTransfer.types.includes("Files")) return;
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void upload(e.dataTransfer.files);
                }}
                className={cn(
                  "min-w-0 flex-1 overflow-y-auto p-4 outline-none md:px-6",
                  picked.length > 0 && "pb-24",
                  dragging && "bg-accent/50 ring-2 ring-primary ring-inset",
                )}
              >
                {tree.isLoading ? (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
                    {rangeKeys(12, "sk").map((k) => (
                      <Skeleton key={k} className="aspect-square w-full" />
                    ))}
                  </div>
                ) : shown.length === 0 ? (
                  <EmptyState
                    icon={ImageIcon}
                    title={query ? "Tidak ada yang cocok" : "Folder ini kosong"}
                    description={
                      canEdit && !query
                        ? "Tarik file ke sini, atau klik Unggah. Gambar, PDF, dokumen Office, CSV, dan ZIP."
                        : "Coba kata kunci lain."
                    }
                  />
                ) : (
                  <>
                    {view === "list" && (
                      <div className="flex items-center gap-2 border-b pr-2 pb-1 pl-3">
                        <Checkbox
                          aria-label="Pilih semua"
                          checked={picked.length === shown.length ? true : picked.length ? "indeterminate" : false}
                          onCheckedChange={() =>
                            setSelected(picked.length === shown.length ? [] : shown.map((e) => e.path))
                          }
                        />
                        <span className="size-9 shrink-0" />
                        {sortButton("name", "Nama", "mr-auto ml-1")}
                        {sortButton("size", "Ukuran", "w-20 shrink-0 justify-end")}
                        {sortButton("date", "Tanggal", "hidden w-36 shrink-0 justify-end sm:flex")}
                      </div>
                    )}
                    <div
                      className={cn(
                        view === "grid" ? "grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3" : "grid gap-0.5 pt-1",
                      )}
                      onClick={(e) => e.target === e.currentTarget && setSelected([])}
                    >
                      {shown.map((entry) => {
                        const isSelected = selected.includes(entry.path);
                        const isCut = clipboard?.mode === "cut" && clipboard.paths.includes(entry.path);
                        const targets = isSelected ? paths : [entry.path];
                        return (
                          <div key={entry.path} className="group/tile relative">
                            <ContextMenu>
                              <ContextMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  title={entry.name}
                                  draggable={canEdit}
                                  onDragStart={(e) => {
                                    if (!isSelected) setSelected([entry.path]);
                                    e.dataTransfer.setData(MOVE_TYPE, targets.join("\n"));
                                    e.dataTransfer.effectAllowed = "move";
                                    setDragged(targets);
                                  }}
                                  onDragEnd={() => {
                                    setDragged(null);
                                    setDropOn(null);
                                  }}
                                  {...(entry.file ? {} : dropProps(entry.path))}
                                  onClick={(e) => select(entry, e)}
                                  onDoubleClick={() => open(entry)}
                                  onContextMenu={() => !isSelected && setSelected([entry.path])}
                                  className={cn(
                                    "h-auto font-normal",
                                    view === "grid"
                                      ? "flex w-full flex-col items-stretch gap-2 p-2"
                                      : "flex w-full items-center justify-start gap-3 py-1.5 pr-2 pl-9",
                                    isSelected && "bg-accent ring-2 ring-primary",
                                    dropOn === entry.path && "bg-primary/10 ring-2 ring-primary",
                                    isCut && "opacity-50",
                                  )}
                                >
                                  {view === "grid" ? (
                                    <>
                                      <span className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted">
                                        {thumb(entry, false)}
                                      </span>
                                      <span className="grid text-left">
                                        <span className="truncate text-sm font-medium">{entry.name}</span>
                                        <span className="truncate text-xs text-muted-foreground">
                                          {query ? parentOf(entry.path) : entry.file ? sizeText(entry.file.sizeBytes) : folderText(entry.path)}
                                        </span>
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted">
                                        {thumb(entry, true)}
                                      </span>
                                      <span className="grid min-w-0 flex-1 text-left">
                                        <span className="truncate text-sm">{entry.name}</span>
                                        {query && (
                                          <span className="truncate text-xs text-muted-foreground">{parentOf(entry.path)}</span>
                                        )}
                                      </span>
                                      <span className="w-20 shrink-0 text-right text-xs text-muted-foreground">
                                        {sizeText(entry.file?.sizeBytes ?? stats.get(entry.path)?.bytes ?? 0)}
                                      </span>
                                      <span className="hidden w-36 shrink-0 text-right text-xs text-muted-foreground sm:block">
                                        {formatDateTime(entry.date)}
                                      </span>
                                    </>
                                  )}
                                </Button>
                              </ContextMenuTrigger>
                              <ContextMenuContent className="w-52">
                                {targets.length === 1 && (
                                  <ContextMenuItem onSelect={() => open(entry)}>
                                    {entry.file ? <ExternalLink /> : <FolderOpen />} Buka
                                  </ContextMenuItem>
                                )}
                                <ContextMenuItem className="lg:hidden" onSelect={() => setDetailsOpen(true)}>
                                  <Info /> Detail
                                </ContextMenuItem>
                                {entry.file && targets.length === 1 && (
                                  <>
                                    <ContextMenuItem asChild>
                                      <a href={`${entry.file.url}?download=1`}>
                                        <Download /> Unduh
                                      </a>
                                    </ContextMenuItem>
                                    <ContextMenuItem onSelect={() => entry.file && copyLink(entry.file)}>
                                      <Link2 /> Salin tautan
                                    </ContextMenuItem>
                                  </>
                                )}
                                {canEdit && (
                                  <>
                                    <ContextMenuSeparator />
                                    <ContextMenuItem onSelect={() => copy(targets)}>
                                      <Copy /> Salin <ContextMenuShortcut>Ctrl+C</ContextMenuShortcut>
                                    </ContextMenuItem>
                                    <ContextMenuItem onSelect={() => cut(targets)}>
                                      <Scissors /> Potong <ContextMenuShortcut>Ctrl+X</ContextMenuShortcut>
                                    </ContextMenuItem>
                                    <ContextMenuItem onSelect={() => pick("move", targets)}>
                                      <FolderInput /> Pindahkan ke…
                                    </ContextMenuItem>
                                    <ContextMenuItem onSelect={() => pick("copy", targets)}>
                                      <Copy /> Salin ke…
                                    </ContextMenuItem>
                                    {clipboard && !entry.file && targets.length === 1 && (
                                      <ContextMenuItem onSelect={() => paste(entry.path)}>
                                        <ClipboardPaste /> Tempel ke folder ini
                                      </ContextMenuItem>
                                    )}
                                    {targets.length === 1 && (
                                      <ContextMenuItem onSelect={() => rename(entry)}>
                                        <Pencil /> Ganti nama <ContextMenuShortcut>F2</ContextMenuShortcut>
                                      </ContextMenuItem>
                                    )}
                                  </>
                                )}
                                {canDelete && (
                                  <>
                                    <ContextMenuSeparator />
                                    <ContextMenuItem variant="destructive" onSelect={() => remove(targets)}>
                                      <Trash2 /> Hapus{targets.length > 1 && ` ${targets.length} item`}
                                      <ContextMenuShortcut>Del</ContextMenuShortcut>
                                    </ContextMenuItem>
                                  </>
                                )}
                              </ContextMenuContent>
                            </ContextMenu>
                            {/* Beside the tile, not inside it: a button cannot hold another one. Always shown on touch screens. */}
                            <Checkbox
                              aria-label={`Pilih ${entry.name}`}
                              checked={isSelected}
                              onCheckedChange={() => toggle(entry.path)}
                              className={cn(
                                "absolute bg-background",
                                view === "grid" ? "top-3.5 left-3.5" : "top-1/2 left-3 -translate-y-1/2",
                                !selected.length &&
                                  "opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
                              )}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </ContextMenuTrigger>
            {canEdit && (
              <ContextMenuContent className="w-52">
                <ContextMenuItem onSelect={() => setPrompt({ kind: "folder" })}>
                  <FolderPlus /> Folder baru
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => fileInput.current?.click()}>
                  <Upload /> Unggah file
                </ContextMenuItem>
                <ContextMenuItem disabled={!clipboard} onSelect={() => paste(folder)}>
                  <ClipboardPaste /> Tempel <ContextMenuShortcut>Ctrl+V</ContextMenuShortcut>
                </ContextMenuItem>
              </ContextMenuContent>
            )}
          </ContextMenu>

          <SelectionBar count={picked.length} onClear={() => setSelected([])} contained>
            {picked.length < shown.length && (
              <Button variant="ghost" size="sm" onClick={() => setSelected(shown.map((e) => e.path))}>
                Pilih semua
              </Button>
            )}
            {canEdit && (
              <>
                <Button variant="ghost" size="sm" title="Pindahkan ke…" onClick={() => pick("move", paths)}>
                  <FolderInput className="size-4" /> <span className="hidden sm:inline">Pindahkan ke…</span>
                </Button>
                <Button variant="ghost" size="sm" title="Salin ke…" onClick={() => pick("copy", paths)}>
                  <Copy className="size-4" /> <span className="hidden sm:inline">Salin ke…</span>
                </Button>
              </>
            )}
            {pickedFiles.length > 0 && (
              <Button variant="ghost" size="sm" title="Unduh file yang dipilih" onClick={() => downloadAll(pickedFiles)}>
                <Download className="size-4" />{" "}
                <span className="hidden sm:inline">
                  Unduh{pickedFiles.length < picked.length && ` ${pickedFiles.length} file`}
                </span>
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                size="sm"
                title="Hapus"
                className="text-destructive hover:text-destructive"
                onClick={() => remove(paths)}
              >
                <Trash2 className="size-4" /> <span className="hidden sm:inline">Hapus</span>
              </Button>
            )}
          </SelectionBar>
        </div>

        <aside className="hidden w-72 shrink-0 overflow-y-auto border-l lg:block">
          <MediaDetails {...detailsProps} onView={(e) => setViewing(e.path)} />
        </aside>
      </div>

      {/* Phones and tablets have no room for the side panel: it opens as a sheet. */}
      <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
        <SheetContent className="w-80 gap-0 overflow-y-auto p-0 lg:hidden">
          <SheetHeader className="border-b">
            <SheetTitle>Detail</SheetTitle>
          </SheetHeader>
          <MediaDetails
            {...detailsProps}
            onView={(e) => {
              setDetailsOpen(false);
              setViewing(e.path);
            }}
          />
        </SheetContent>
      </Sheet>

      <MediaViewer
        files={shown.filter((e) => e.file)}
        current={viewing}
        onChange={setViewing}
        onClose={() => setViewing(null)}
      />

      <FolderPicker
        picker={picker}
        folders={folders}
        current={folder}
        onClose={() => setPicker(null)}
        onPick={sendTo}
      />

      <NamePrompt
        prompt={prompt}
        onClose={() => setPrompt(null)}
        onSubmit={(name) => {
          if (!prompt) return;
          setPrompt(null);
          void act(
            prompt.kind === "folder"
              ? apiClient.POST("/api/internal/media/folders", { body: { parent: folder, name } })
              : apiClient.POST("/api/internal/media/rename", { body: { path: prompt.entry.path, name } }),
          );
        }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Hapus ${toDelete?.length === 1 ? nameOf(toDelete[0]) : `${toDelete?.length ?? 0} item`}?`}
        description="Dihapus permanen, termasuk isi folder. Tautan yang sudah dibagikan tidak akan berfungsi lagi."
        confirmText="Hapus"
        onConfirm={() => {
          if (!toDelete) return;
          const paths = toDelete;
          setToDelete(null);
          setSelected([]);
          void act(apiClient.POST("/api/internal/media/delete", { body: { paths } }), "Dihapus.");
        }}
      />
    </div>
  );
}

/** The name dialog for a new folder or a rename. */
function NamePrompt({
  prompt,
  onClose,
  onSubmit,
}: {
  prompt: Prompt | null;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  return (
    <Dialog open={prompt !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        {/* Keyed so each opening starts from its own name. */}
        {prompt && (
          <NameForm
            key={prompt.kind === "rename" ? prompt.entry.path : "folder"}
            prompt={prompt}
            onClose={onClose}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

const nameSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi.").max(200, "Nama paling banyak 200 karakter."),
});

function NameForm({
  prompt,
  onClose,
  onSubmit,
}: {
  prompt: Prompt;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const form = useAppForm({
    defaultValues: { name: prompt.kind === "rename" ? prompt.entry.name : "" },
    validators: { onSubmit: nameSchema },
    onSubmit: ({ value }) => onSubmit(value.name.trim()),
  });
  // A file's name is selected without its extension, so typing replaces just that.
  useEffect(() => {
    const input = ref.current?.querySelector("input");
    if (!input) return;
    const dot = prompt.kind === "rename" && prompt.entry.file ? input.value.lastIndexOf(".") : -1;
    input.focus();
    input.setSelectionRange(0, dot > 0 ? dot : input.value.length);
  }, [prompt]);

  return (
    <form ref={ref} noValidate onSubmit={submitHandler(form)} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{prompt.kind === "rename" ? "Ganti nama" : "Folder baru"}</DialogTitle>
      </DialogHeader>
      <form.AppField name="name">{(f) => <f.TextField label="Nama" maxLength={200} />}</form.AppField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <form.AppForm>
          <form.SubmitButton>Simpan</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
