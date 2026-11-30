import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

import type { MediaResponse } from "@/bindings/MediaResponse";
import { copyLink, EntryIcon, sizeText, type Entry } from "./media-details";

/** Text files larger than this are offered as a download instead. */
const MAX_TEXT_BYTES = 1024 * 1024;

const isText = (m: MediaResponse) => m.contentType === "text/plain" || m.contentType === "text/csv";

function TextPreview({ file }: { file: MediaResponse }) {
  const text = useQuery({
    queryKey: ["media-text", file.url],
    queryFn: () => fetch(file.url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.statusText)))),
  });
  if (text.isLoading) return <Skeleton className="size-full" />;
  if (text.isError) return <p className="m-auto text-sm text-muted-foreground">File gagal dimuat.</p>;
  return (
    <pre className="size-full overflow-auto rounded-md bg-muted p-4 font-mono text-xs whitespace-pre">{text.data}</pre>
  );
}

function Preview({ file }: { file: MediaResponse }) {
  if (file.isImage) return <img src={file.url} alt={file.name} className="m-auto max-h-full max-w-full object-contain" />;
  if (file.contentType === "application/pdf")
    return <iframe src={file.url} title={file.name} className="size-full rounded-md border-0 bg-muted" />;
  if (isText(file) && file.sizeBytes <= MAX_TEXT_BYTES) return <TextPreview key={file.url} file={file} />;
  return (
    <div className="m-auto flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
      <EntryIcon entry={{ path: file.path, name: file.name, date: file.createdAt, file }} className="size-16" />
      <p>Pratinjau belum tersedia untuk file ini. Unduh untuk membukanya.</p>
      <Button size="sm" asChild>
        <a href={`${file.url}?download=1`}>
          <Download className="mr-2 size-4" /> Unduh ({sizeText(file.sizeBytes)})
        </a>
      </Button>
    </div>
  );
}

/** A file shown inside Media, with the folder's other files one arrow key away. */
export function MediaViewer({
  files,
  current,
  onChange,
  onClose,
}: {
  files: Entry[];
  current: string | null;
  onChange: (path: string) => void;
  onClose: () => void;
}) {
  const index = files.findIndex((e) => e.path === current);
  const file = files[index]?.file;
  const step = (by: number) => files.length > 1 && onChange(files[(index + by + files.length) % files.length].path);

  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="flex h-[90svh] max-w-[min(92vw,80rem)] flex-col gap-3 p-4 sm:max-w-[min(92vw,80rem)]"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        {file && (
          <>
            <DialogHeader className="flex-row items-center gap-2 pr-8 text-left">
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate">{file.name}</DialogTitle>
                <DialogDescription>
                  {sizeText(file.sizeBytes)}
                  {files.length > 1 && ` · ${index + 1} dari ${files.length}`}
                </DialogDescription>
              </div>
              {files.length > 1 && (
                <>
                  <Button variant="ghost" size="icon" title="Sebelumnya (←)" onClick={() => step(-1)}>
                    <ChevronLeft className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Berikutnya (→)" onClick={() => step(1)}>
                    <ChevronRight className="size-4" />
                  </Button>
                </>
              )}
              <Button variant="ghost" size="icon" title="Salin tautan" onClick={() => copyLink(file)}>
                <Link2 className="size-4" />
              </Button>
              <Button variant="ghost" size="icon" title="Buka di tab baru" asChild>
                <a href={file.url} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" />
                </a>
              </Button>
              <Button variant="ghost" size="icon" title="Unduh" asChild>
                <a href={`${file.url}?download=1`}>
                  <Download className="size-4" />
                </a>
              </Button>
            </DialogHeader>
            <div className="flex min-h-0 flex-1">
              <Preview file={file} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
