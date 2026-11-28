import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAvatarUrl } from "@/hooks/use-avatar";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { cropImage, ImageCropDialog } from "@/components/shared/image-crop-dialog";
import { formatBytes, imageFileProblem } from "@/modules/core/account/image-file-rule";

import type { Area } from "react-easy-crop";

const MAX_SIDE = 512;

// The raw pick may be large: the crop is re-encoded as a small JPEG under the server's 1 MB cap.
const PHOTO_RULE = {
  types: ["image/jpeg", "image/png", "image/webp"],
  typeLabel: "JPG, PNG, atau WEBP",
  maxBytes: 2 * 1024 * 1024,
};

/** Profile photo (T9.9), uploaded straight to `/me` so staff need no media permission. */
export function AvatarPanel() {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const profile = $api.useQuery("get", "/api/internal/me/profile");
  const upload = $api.useMutation("put", "/api/internal/me/profile/avatar");
  const remove = $api.useMutation("delete", "/api/internal/me/profile/avatar");
  const previewUrl = useAvatarUrl();
  const [error, setError] = useState<string | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  const fail = (message: string) => {
    setError(message);
    toast.error(message);
  };
  const onError = (e: unknown) =>
    fail(e instanceof ApiClientError ? e.userMessage : "Gagal mengunggah foto. Coba lagi.");

  const onSuccess = (message: string) => () => {
    setError(null);
    toast.success(message);
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/me/profile"] });
  };

  const closeCrop = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  };

  const selectFile = (file: File) => {
    const problem = imageFileProblem(file, PHOTO_RULE);
    if (problem) return fail(problem);
    setError(null);
    setCropSrc(URL.createObjectURL(file));
  };

  const uploadCrop = async (area: Area) => {
    if (!cropSrc) return;
    try {
      const canvas = await cropImage(cropSrc, area, MAX_SIDE);
      const imageBase64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1] ?? "";
      upload.mutate(
        { body: { imageBase64, contentType: "image/jpeg" } },
        { onSuccess: onSuccess("Foto diperbarui."), onError },
      );
    } catch {
      fail("Berkas ini rusak atau bukan gambar yang bisa dibaca.");
    }
    closeCrop();
  };

  const busy = upload.isPending || remove.isPending;
  const hasPhoto = Boolean(profile.data?.avatarUrl);
  const canRemove = hasPhoto;
  const initials = (profile.data?.name ?? profile.data?.email ?? "?").slice(0, 2).toUpperCase();

  return (
    <div className="flex items-center gap-4">
      {profile.isLoading ? (
        <Skeleton className="size-20 shrink-0 rounded-full" />
      ) : (
        <Avatar className="size-20 shrink-0">
          {previewUrl && (
            <AvatarImage src={previewUrl} alt="Foto profil" className="object-cover" />
          )}
          <AvatarFallback className="text-lg">{initials}</AvatarFallback>
        </Avatar>
      )}

      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Foto wajah yang jelas, supaya rekan kerja mengenali Anda.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            <ImagePlus className="size-4" />{" "}
            {upload.isPending ? "Mengunggah…" : hasPhoto ? "Ganti Foto" : "Unggah Foto"}
          </Button>
          {canRemove && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => remove.mutate({}, { onSuccess: onSuccess("Foto dihapus."), onError })}
            >
              <Trash2 className="size-4" /> Hapus
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {PHOTO_RULE.typeLabel}, maksimal {formatBytes(PHOTO_RULE.maxBytes)}
        </p>
        {error && (
          <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
            <CircleAlert className="mt-px size-3.5 shrink-0" /> {error}
          </p>
        )}
        {/* Hidden file input triggered by a Button — allowed by AGENTS.md § Frontend UI. */}
        <input
          ref={fileRef}
          type="file"
          accept={PHOTO_RULE.types.join(",")}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) selectFile(file);
          }}
        />
        <ImageCropDialog
          key={cropSrc}
          src={cropSrc}
          title="Potong Foto Profil"
          aspect={1}
          round
          onCancel={closeCrop}
          onConfirm={(area) => void uploadCrop(area)}
        />
      </div>
    </div>
  );
}
