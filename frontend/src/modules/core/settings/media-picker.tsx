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

/** A setting that holds the id of an image in Media (`""` = none). */
export function MediaPicker({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
        {value ? (
          <img src={`/api/media/${value}/file`} alt="" className="size-full object-contain" />
        ) : (
          <ImageIcon className="size-5 text-muted-foreground" />
        )}
      </div>
      <Button id={id} type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        {value ? "Ganti" : "Pilih gambar"}
      </Button>
      {value && !disabled && (
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
          <X className="mr-1 size-4" /> Hapus
        </Button>
      )}
      {open && (
        <PickerDialog
          onClose={() => setOpen(false)}
          onPick={(picked) => {
            onChange(picked);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

function PickerDialog({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  // ponytail: first 100 files only; add search/paging here when libraries grow past that.
  const list = $api.useQuery("get", "/api/media", { params: { query: { pageSize: 100 } } });
  const images = (list.data?.items ?? []).filter((m) => m.isImage);

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const body = new FormData();
    body.append("file", file);
    try {
      const { data, error } = await apiClient.POST("/api/media", { body });
      if (error) throw error;
      void queryClient.invalidateQueries({ queryKey: ["get", "/api/media"] });
      if (data?.isImage) onPick(data.id);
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
          <DialogTitle>Pilih gambar</DialogTitle>
          <DialogDescription>Dari Media, atau unggah gambar baru (JPG, PNG, WebP, GIF).</DialogDescription>
        </DialogHeader>
        <input
          ref={fileInput}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.gif"
          className="hidden"
          onChange={(e) => void upload(e.target.files?.[0])}
        />
        <Button variant="outline" className="justify-self-start" disabled={uploading} onClick={() => fileInput.current?.click()}>
          <Upload className="mr-2 size-4" /> {uploading ? "Mengunggah…" : "Unggah gambar"}
        </Button>
        {list.isError && (
          <p className="text-sm text-destructive">Media tidak bisa dimuat. Pastikan Anda punya izin melihat Media.</p>
        )}
        <div className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
          {list.isLoading && rangeKeys(10, "sk").map((k) => <Skeleton key={k} className="aspect-square" />)}
          {images.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.name}
              onClick={() => onPick(m.id)}
              className={cn(
                "aspect-square overflow-hidden rounded-md border bg-muted/40 outline-none",
                "hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-primary",
              )}
            >
              <img src={m.url} alt={m.name} loading="lazy" className="size-full object-contain" />
            </button>
          ))}
        </div>
        {!list.isLoading && !list.isError && images.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada gambar di Media.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
