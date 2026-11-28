import { useDeferredValue, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, File, FileText, ImageIcon, Link2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { $api, apiClient } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/clock";
import { PERMISSIONS } from "@/lib/rbac";
import { rangeKeys } from "@/lib/utils";

import type { MediaResponse } from "@/bindings/MediaResponse";

const PAGE_SIZE = 24;
/** Same list as the server (`ALLOWED` in src/models/medias.rs); the server is the one that enforces it. */
const ACCEPT = ".jpg,.jpeg,.png,.webp,.gif,.pdf,.csv,.txt,.zip,.docx,.xlsx,.pptx";

const sizeText = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const errorText = (e: unknown, fallback: string) => (e instanceof ApiClientError ? e.userMessage : fallback);

/** Media library: files uploaded once and linked from anywhere (logo, announcements, …). */
export function MediaPage() {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canUpload = can(PERMISSIONS.CORE_MEDIA_CREATE);
  const canDelete = can(PERMISSIONS.CORE_MEDIA_DELETE);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(0);
  const [toDelete, setToDelete] = useState<MediaResponse | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const deferredSearch = useDeferredValue(search.trim());

  const list = $api.useQuery(
    "get",
    "/api/internal/media",
    { params: { query: { page, pageSize: PAGE_SIZE, search: deferredSearch || undefined } } },
    { placeholderData: (prev) => prev },
  );
  const remove = $api.useMutation("delete", "/api/internal/media/{id}");
  const items = list.data?.items ?? [];
  const totalPages = Math.max(list.data?.total_pages ?? 1, 1);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/media"] });

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(files.length);
    for (const file of Array.from(files)) {
      const body = new FormData();
      body.append("file", file);
      try {
        const { error } = await apiClient.POST("/api/internal/media", { body });
        if (error) throw error;
        toast.success(`${file.name} diunggah.`);
      } catch (e) {
        toast.error(`${file.name}: ${errorText(e, "gagal diunggah.")}`);
      }
      setUploading((n) => n - 1);
    }
    if (fileInput.current) fileInput.current.value = "";
    setPage(1);
    refresh();
  }

  const copyLink = (m: MediaResponse) =>
    navigator.clipboard
      .writeText(new URL(m.url, window.location.origin).toString())
      .then(() => toast.success("Tautan disalin."))
      .catch(() => toast.error("Gagal menyalin tautan."));

  return (
    <PageContainer
      pageTitle="Media"
      pageDescription="File yang diunggah di sini bisa dibuka oleh siapa pun yang memegang tautannya. Jangan unggah dokumen rahasia."
      pageHeaderAction={
        canUpload && (
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => void upload(e.target.files)}
            />
            <Button onClick={() => fileInput.current?.click()} disabled={uploading > 0}>
              <Upload className="mr-2 size-4" />
              {uploading > 0 ? `Mengunggah ${uploading} file…` : "Unggah file"}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <Input
          className="max-w-xs"
          placeholder="Cari nama file…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />

        {list.isLoading && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {rangeKeys(12, "sk").map((k) => (
              <Skeleton key={k} className="aspect-square w-full" />
            ))}
          </div>
        )}

        {!list.isLoading && items.length === 0 && (
          <EmptyState
            icon={ImageIcon}
            title={deferredSearch ? "Tidak ada file yang cocok" : "Belum ada media"}
            description="Gambar, PDF, dokumen Office, CSV, dan ZIP bisa diunggah di sini."
          />
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {items.map((m) => (
            <Card key={m.id} className="group gap-0 overflow-hidden p-0">
              <a href={m.url} target="_blank" rel="noreferrer" className="flex aspect-square items-center justify-center bg-muted/40">
                {m.isImage ? (
                  <img src={m.url} alt={m.name} loading="lazy" className="size-full object-cover" />
                ) : m.contentType === "application/pdf" ? (
                  <FileText className="size-10 text-muted-foreground" />
                ) : (
                  <File className="size-10 text-muted-foreground" />
                )}
              </a>
              <div className="grid gap-0.5 p-2.5">
                <p className="truncate text-sm font-medium" title={m.name}>
                  {m.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {sizeText(m.sizeBytes)}, {formatDateTime(m.createdAt, false)}
                </p>
                <div className="mt-1 flex gap-1">
                  <Button variant="ghost" size="icon" className="size-7" title="Salin tautan" onClick={() => copyLink(m)}>
                    <Link2 className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="size-7" title="Unduh" asChild>
                    <a href={`${m.url}?download=1`}>
                      <Download className="size-3.5" />
                    </a>
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="ml-auto size-7 text-destructive"
                      title="Hapus"
                      onClick={() => setToDelete(m)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
            Halaman {page} dari {totalPages}
            <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="size-4" />
            </Button>
            <Button variant="outline" size="icon" className="size-8" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Hapus file?"
        description={`${toDelete?.name ?? ""} dihapus permanen. Tautan yang sudah dibagikan tidak akan berfungsi lagi.`}
        confirmText="Hapus"
        isLoading={remove.isPending}
        onConfirm={() =>
          toDelete &&
          remove.mutate(
            { params: { path: { id: toDelete.id } } },
            {
              onSuccess: () => {
                toast.success("File dihapus.");
                setToDelete(null);
                refresh();
              },
              onError: (e: unknown) => toast.error(errorText(e, "Gagal menghapus file.")),
            },
          )
        }
      />
    </PageContainer>
  );
}
