import { Download, Eye, File, FileText, Folder, Link2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/clock";

import type { MediaResponse } from "@/bindings/MediaResponse";

export type Entry = { path: string; name: string; date: string; file?: MediaResponse };

export const parentOf = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";
export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
/** One item by its name, more by their count. */
export const itemsText = (paths: string[]) => (paths.length === 1 ? nameOf(paths[0]) : `${paths.length} item`);
/** A folder as people read it: the top is "Media". */
export const folderName = (path: string) => (path === "/" ? "Media" : nameOf(path));

export const sizeText = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(0)} KB`
      : bytes < 1024 ** 3
        ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
        : `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/** What a folder holds, counting everything inside its subfolders too. */
export type Stats = { folders: number; files: number; bytes: number; s3Bytes: number };

/** Stats for every folder, keyed by path; `"/"` is the whole library. */
export function folderStats(all: Entry[]): Map<string, Stats> {
  const stats = new Map<string, Stats>([["/", { folders: 0, files: 0, bytes: 0, s3Bytes: 0 }]]);
  for (const e of all) if (!e.file) stats.set(e.path, { folders: 0, files: 0, bytes: 0, s3Bytes: 0 });
  for (const e of all) {
    for (let p = parentOf(e.path); ; p = parentOf(p)) {
      const s = stats.get(p);
      if (s) {
        if (!e.file) s.folders += 1;
        else {
          s.files += 1;
          s.bytes += e.file.sizeBytes;
          if (e.file.driver === "s3") s.s3Bytes += e.file.sizeBytes;
        }
      }
      if (p === "/") break;
    }
  }
  return stats;
}

const EMPTY: Stats = { folders: 0, files: 0, bytes: 0, s3Bytes: 0 };
const bytesOf = (e: Entry, stats: Map<string, Stats>) => e.file?.sizeBytes ?? stats.get(e.path)?.bytes ?? 0;

/** "2 folder, 5 file", leaving out a zero. */
export const contentsText = ({ folders, files }: Pick<Stats, "folders" | "files">) =>
  [folders && `${folders} folder`, files && `${files} file`].filter(Boolean).join(", ") || "Kosong";

export const copyLink = (m: MediaResponse) =>
  navigator.clipboard
    .writeText(new URL(m.url, window.location.origin).toString())
    .then(() => toast.success("Tautan disalin."))
    .catch(() => toast.error("Gagal menyalin tautan."));

/** The icon of an entry without a thumbnail. */
export function EntryIcon({ entry, className }: { entry: Entry; className?: string }) {
  const Icon = !entry.file ? Folder : entry.file.contentType === "application/pdf" ? FileText : File;
  return <Icon className={className} />;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

/** Side panel: the selected item or a summary, with the storage the whole library uses at the bottom. */
export function MediaDetails({
  selected,
  shown,
  folder,
  searching,
  stats,
  onView,
}: {
  selected: Entry[];
  shown: Entry[];
  folder: string;
  searching: boolean;
  stats: Map<string, Stats>;
  onView: (entry: Entry) => void;
}) {
  const total = stats.get("/") ?? EMPTY;
  return (
    <div className="flex min-h-full flex-col">
      <Selection selected={selected} shown={shown} folder={folder} searching={searching} stats={stats} onView={onView} />
      <div className="mt-auto grid gap-1 border-t p-4 text-sm">
        <p className="font-semibold">Total penyimpanan</p>
        <p className="text-2xl font-semibold tabular-nums">{sizeText(total.bytes)}</p>
        <p className="text-muted-foreground">{contentsText(total)}</p>
        {total.s3Bytes > 0 && (
          <p className="text-muted-foreground">
            Server {sizeText(total.bytes - total.s3Bytes)} · S3 {sizeText(total.s3Bytes)}
          </p>
        )}
      </div>
    </div>
  );
}

function Selection({
  selected,
  shown,
  folder,
  searching,
  stats,
  onView,
}: {
  selected: Entry[];
  shown: Entry[];
  folder: string;
  searching: boolean;
  stats: Map<string, Stats>;
  onView: (entry: Entry) => void;
}) {
  if (selected.length !== 1) {
    // Nothing selected in a folder: that folder with everything inside it. Otherwise the items themselves.
    const whole = !selected.length && !searching;
    const items = selected.length ? selected : shown;
    const here = whole ? (stats.get(folder) ?? EMPTY) : null;
    const bytes = here ? here.bytes : items.reduce((sum, e) => sum + bytesOf(e, stats), 0);
    const files = items.filter((e) => e.file).length;
    return (
      <div className="grid gap-1 p-4 text-sm">
        <p className="font-semibold">
          {selected.length ? `${selected.length} item dipilih` : searching ? "Hasil pencarian" : folder === "/" ? "Media" : nameOf(folder)}
        </p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          <Row label="Isi">{contentsText(here ?? { folders: items.length - files, files })}</Row>
          <Row label="Ukuran">{sizeText(bytes)}</Row>
        </dl>
        {!selected.length && (
          <p className="mt-3 text-muted-foreground">Klik item untuk melihat detailnya. Klik kanan untuk aksi lainnya.</p>
        )}
      </div>
    );
  }

  const [entry] = selected;
  const m = entry.file;
  const inside = stats.get(entry.path) ?? EMPTY;
  return (
    <div className="flex flex-col gap-4 p-4 text-sm">
      <div className="flex aspect-video items-center justify-center overflow-hidden rounded-md bg-muted">
        {m?.isImage ? (
          <img src={`${m.url}?w=800`} alt={m.name} className="size-full object-contain" />
        ) : (
          <EntryIcon entry={entry} className="size-12 text-muted-foreground" />
        )}
      </div>
      <p className="font-semibold break-words">{entry.name}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
        <Row label="Lokasi">{parentOf(entry.path)}</Row>
        {m ? (
          <>
            <Row label="Jenis">{m.contentType}</Row>
            <Row label="Ukuran">{sizeText(m.sizeBytes)}</Row>
            <Row label="Diunggah">{formatDateTime(m.createdAt)}</Row>
            <Row label="Oleh">{m.uploadedBy ?? "—"}</Row>
            <Row label="Disimpan di">{m.driver === "s3" ? "S3" : "Server"}</Row>
          </>
        ) : (
          <>
            <Row label="Isi">{contentsText(inside)}</Row>
            <Row label="Ukuran">{sizeText(inside.bytes)}</Row>
            <Row label="Dibuat">{formatDateTime(entry.date)}</Row>
          </>
        )}
      </dl>
      {m && (
        <div className="grid gap-2">
          <Button variant="outline" size="sm" onClick={() => copyLink(m)}>
            <Link2 className="mr-2 size-4" /> Salin tautan
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={() => onView(entry)}>
              <Eye className="mr-2 size-4" /> Lihat
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={`${m.url}?download=1`}>
                <Download className="mr-2 size-4" /> Unduh
              </a>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
