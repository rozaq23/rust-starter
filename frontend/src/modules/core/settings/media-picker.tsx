import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImageIcon, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { $api, apiClient } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { cn, rangeKeys } from "@/lib/utils";

export type MediaKind = "image" | "video";

const kindOf = (contentType: string): MediaKind | null =>
  contentType.startsWith("image/") ? "image" : contentType.startsWith("video/") ? "video" : null;

/** The id of an image in Media (`""` = none); with `video`, a video file may be picked too. */
export function MediaPicker({
  id,
  value,
  disabled,
  video = false,
  kind = "image",
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  /** Also offer video files (mp4, webm). */
  video?: boolean;
  /** What `value` is, for the preview. */
  kind?: MediaKind;
  onChange: (value: string, kind?: MediaKind) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
        {value && kind === "video" ? (
          <video src={`/files/${value}`} muted preload="metadata" className="size-full object-cover" />
        ) : value ? (
          <img src={`/files/${value}?w=320`} alt="" className="size-full object-contain" />
        ) : (
          <ImageIcon className="size-5 text-muted-foreground" />
        )}
      </div>
      <Button id={id} type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        {value ? "Ganti" : video ? "Pilih gambar atau video" : "Pilih gambar"}
      </Button>
      {value && !disabled && (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
          <X className="mr-1 size-4" /> Hapus
        </Button>
      )}
      {open && (
        <PickerDialog
          video={video}
          onClose={() => setOpen(false)}
          onPick={(picked, pickedKind) => {
            onChange(picked, pickedKind);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function PickerDialog({
  video,
  onClose,
  onPick,
}: {
  video: boolean;
  onClose: () => void;
  onPick: (id: string, kind: MediaKind) => void;
}) {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  // ponytail: first 100 files only; add search/paging here when libraries grow past that.
  const list = $api.useQuery("get", "/api/internal/media", { params: { query: { pageSize: 100 } } });
  const usable = (kind: MediaKind | null): kind is MediaKind => kind === "image" || (video && kind === "video");
  const images = (list.data?.items ?? []).filter((m) => usable(kindOf(m.contentType)));
  const noun = video ? "gambar atau video" : "gambar";

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const body = new FormData();
    body.append("file", file);
    try {
      const { data, error } = await apiClient.POST("/api/internal/media", { body });
      if (error) throw error;
      void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/media"] });
      const kind = data ? kindOf(data.contentType) : null;
      if (data && usable(kind)) onPick(data.id, kind);
    } catch (e) {
      toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal mengunggah.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pilih {noun}</DialogTitle>
          <DialogDescription>
            Dari Media, atau unggah {noun} baru (JPG, PNG, WebP, GIF{video ? ", MP4, WebM" : ""}).
          </DialogDescription>
        </DialogHeader>
        <input
          ref={fileInput}
          type="file"
          accept={video ? ".jpg,.jpeg,.png,.webp,.gif,.mp4,.webm" : ".jpg,.jpeg,.png,.webp,.gif"}
          className="hidden"
          onChange={(e) => void upload(e.target.files?.[0])}
        />
        <Button variant="outline" className="justify-self-start" disabled={uploading} onClick={() => fileInput.current?.click()}>
          <Upload className="mr-2 size-4" /> {uploading ? "Mengunggah…" : `Unggah ${noun}`}
        </Button>
        {list.isError && (
          <p className="text-sm text-destructive">Media tidak bisa dimuat. Pastikan Anda punya izin melihat Media.</p>
        )}
        <div className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
          {list.isLoading && rangeKeys(10, "sk").map((k) => <Skeleton key={k} className="aspect-square" />)}
          {images.map((m) => (
            <Button
              key={m.id}
              type="button"
              variant="outline"
              title={m.name}
              onClick={() => onPick(m.id, kindOf(m.contentType) ?? "image")}
              className="aspect-square h-auto overflow-hidden bg-muted/40 p-0 hover:ring-2 hover:ring-primary"
            >
              {kindOf(m.contentType) === "video" ? (
                <video src={m.url} muted preload="metadata" className="size-full object-cover" />
              ) : (
                <img src={`${m.url}?w=320`} alt={m.name} loading="lazy" className="size-full object-contain" />
              )}
            </Button>
          ))}
        </div>
        {!list.isLoading && !list.isError && images.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada {noun} di Media.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
