import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/confirm-dialog";
import type { ColumnDef } from "@/components/data-table/column-def";
import { DataTable } from "@/components/data-table/data-table";
import { FieldErrors, submitHandler, useAppForm } from "@/components/form";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/clock";
import { PERMISSIONS } from "@/lib/rbac";

import type { AnnouncementResponse } from "@/bindings/AnnouncementResponse";

const LEVELS = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Peringatan" },
  { value: "danger", label: "Penting" },
];

/** Mirrors `DISPLAYS` in src/models/announcements.rs. */
const DISPLAYS = [
  { value: "dialog", label: "Dialog di Beranda" },
  { value: "list", label: "Hanya di daftar" },
];
const DISPLAY_SHORT: Record<string, string> = { dialog: "Dialog", list: "Daftar" };

const errorText = (e: unknown, fallback: string) => (e instanceof ApiClientError ? e.userMessage : fallback);

/** ISO timestamp → the `yyyy-MM-ddTHH:mm` value DateTimePicker holds, in the browser's zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

function status(a: AnnouncementResponse): { label: string; variant: "default" | "secondary" | "outline" } {
  const now = Date.now();
  if (a.startsAt && new Date(a.startsAt).getTime() > now) return { label: "Terjadwal", variant: "secondary" };
  if (a.endsAt && new Date(a.endsAt).getTime() <= now) return { label: "Selesai", variant: "outline" };
  return { label: "Tayang", variant: "default" };
}

/** Konten > Pengumuman: announcements for everyone or for chosen roles, optionally scheduled. */
export function AnnouncementsPage() {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canManage = can(PERMISSIONS.CORE_ANNOUNCEMENT_MANAGE);
  const list = $api.useQuery("get", "/api/internal/announcements");
  const roles = $api.useQuery("get", "/api/internal/roles", {}, { enabled: canManage });
  const remove = $api.useMutation("delete", "/api/internal/announcements/{id}");
  const [editing, setEditing] = useState<AnnouncementResponse | "new" | null>(null);
  const [toDelete, setToDelete] = useState<AnnouncementResponse | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/announcements"] });
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/announcements/active"] });
  };
  const roleName = (id: string) => roles.data?.find((r) => r.id === id)?.name ?? "peran terhapus";
  const items = list.data ?? [];

  const columns: ColumnDef<AnnouncementResponse>[] = [
    {
      id: "judul",
      header: "Judul",
      cell: ({ row: { original: a } }) => (
        <>
          <div className="font-medium">{a.title}</div>
          <div className="text-xs text-muted-foreground">
            {LEVELS.find((l) => l.value === a.level)?.label} · {DISPLAY_SHORT[a.display] ?? a.display}
            {a.createdBy ? `, oleh ${a.createdBy}` : ""}
          </div>
        </>
      ),
    },
    {
      id: "untuk",
      header: "Untuk",
      cell: ({ row: { original: a } }) => (a.roleIds.length === 0 ? "Semua pengguna" : a.roleIds.map(roleName).join(", ")),
    },
    {
      id: "jadwal",
      header: "Jadwal",
      cell: ({ row: { original: a } }) => (
        <span className="text-xs text-muted-foreground">
          {a.startsAt ? formatDateTime(a.startsAt) : "Sekarang"} – {a.endsAt ? formatDateTime(a.endsAt) : "seterusnya"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row: { original: a } }) => {
        const s = status(a);
        return <Badge variant={s.variant}>{s.label}</Badge>;
      },
    },
    ...(canManage
      ? [
          {
            id: "aksi",
            header: "",
            cell: ({ row: { original: a } }) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="icon" className="size-8" title="Ubah" onClick={() => setEditing(a)}>
                  <Pencil className="size-4" />
                </Button>
                <Button variant="ghost" size="icon" className="size-8 text-destructive" title="Hapus" onClick={() => setToDelete(a)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ),
          } satisfies ColumnDef<AnnouncementResponse>,
        ]
      : []),
  ];

  return (
    <PageContainer
      pageTitle="Pengumuman"
      pageDescription="Tampil sebagai dialog di Beranda sampai dibaca, untuk semua pengguna atau peran tertentu, bisa dijadwalkan."
      pageHeaderAction={
        canManage && (
          <Button onClick={() => setEditing("new")}>
            <Plus className="mr-2 size-4" /> Pengumuman baru
          </Button>
        )
      }
    >
      {!list.isLoading && items.length === 0 && (
        <EmptyState
          icon={Megaphone}
          title="Belum ada pengumuman"
          description="Pengumuman tampil sebagai dialog di Beranda dan tetap bisa dibuka dari ikon megafon."
          action={
            canManage && (
              <Button onClick={() => setEditing("new")}>
                <Plus className="mr-2 size-4" /> Pengumuman baru
              </Button>
            )
          }
        />
      )}
      {(list.isLoading || items.length > 0) && (
        <DataTable columns={columns} data={items} isLoading={list.isLoading} getRowId={(a) => a.id} disableDefaultRecencySort />
      )}

      {editing && (
        <AnnouncementDialog
          initial={editing === "new" ? null : editing}
          roles={(roles.data ?? []).map((r) => ({ id: r.id, name: r.name }))}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Hapus pengumuman?"
        description={`"${toDelete?.title ?? ""}" tidak akan tampil lagi.`}
        confirmText="Hapus"
        isLoading={remove.isPending}
        onConfirm={() =>
          toDelete &&
          remove.mutate(
            { params: { path: { id: toDelete.id } } },
            {
              onSuccess: () => {
                toast.success("Pengumuman dihapus.");
                setToDelete(null);
                refresh();
              },
              onError: (e: unknown) => toast.error(errorText(e, "Gagal menghapus.")),
            },
          )
        }
      />
    </PageContainer>
  );
}

const announcementSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter."),
  body: z.string(),
  level: z.string(),
  display: z.string(),
  roleIds: z.array(z.string()),
  startsAt: z.string(),
  endsAt: z.string(),
});

function AnnouncementDialog({
  initial,
  roles,
  onClose,
  onSaved,
}: {
  initial: AnnouncementResponse | null;
  roles: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const create = $api.useMutation("post", "/api/internal/announcements");
  const update = $api.useMutation("put", "/api/internal/announcements/{id}");
  const busy = create.isPending || update.isPending;
  const form = useAppForm({
    defaultValues: {
      title: initial?.title ?? "",
      body: initial?.body ?? "",
      level: initial?.level ?? "info",
      display: initial?.display ?? "dialog",
      roleIds: initial?.roleIds ?? [],
      startsAt: toLocalInput(initial?.startsAt ?? null),
      endsAt: toLocalInput(initial?.endsAt ?? null),
    },
    validators: { onSubmit: announcementSchema },
    onSubmit: async ({ value }) => {
      const payload = {
        title: value.title,
        body: value.body || null,
        level: value.level,
        display: value.display,
        roleIds: value.roleIds,
        startsAt: fromLocalInput(value.startsAt),
        endsAt: fromLocalInput(value.endsAt),
      };
      try {
        if (initial) await update.mutateAsync({ params: { path: { id: initial.id } }, body: payload });
        else await create.mutateAsync({ body: payload });
      } catch (e) {
        toast.error(errorText(e, "Gagal menyimpan."));
        return;
      }
      toast.success(initial ? "Pengumuman diperbarui." : "Pengumuman dibuat.");
      onSaved();
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <form noValidate onSubmit={submitHandler(form)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{initial ? "Ubah pengumuman" : "Pengumuman baru"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <form.AppField name="title">{(f) => <f.TextField label="Judul" required maxLength={120} />}</form.AppField>
            <form.AppField name="body">
              {(f) => <f.TextareaField label="Isi (opsional)" rows={3} maxLength={2000} />}
            </form.AppField>
            <div className="grid gap-3 sm:grid-cols-2">
              <form.AppField name="level">{(f) => <f.SelectField label="Jenis" options={LEVELS} />}</form.AppField>
              <form.AppField name="display">
                {(f) => <f.SelectField label="Tampilkan sebagai" options={DISPLAYS} />}
              </form.AppField>
            </div>
            <form.AppField name="roleIds">
              {(field) => (
                <div className="grid gap-1.5">
                  <Label>Untuk peran (kosong = semua pengguna)</Label>
                  <div className="flex max-h-32 flex-wrap gap-x-4 gap-y-1.5 overflow-y-auto rounded-md border p-2.5">
                    {roles.map((r) => (
                      <Label key={r.id} className="font-normal">
                        <Checkbox
                          checked={field.state.value.includes(r.id)}
                          onCheckedChange={(c) =>
                            field.handleChange((ids) => (c ? [...ids, r.id] : ids.filter((i) => i !== r.id)))
                          }
                        />
                        {r.name}
                      </Label>
                    ))}
                  </div>
                  <FieldErrors />
                </div>
              )}
            </form.AppField>
            <form.AppField name="startsAt">
              {(f) => <f.DateTimeField label="Mulai (kosong = sekarang)" placeholder="Sekarang" />}
            </form.AppField>
            <form.AppField name="endsAt">
              {(f) => <f.DateTimeField label="Selesai (kosong = seterusnya)" placeholder="Seterusnya" />}
            </form.AppField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <form.AppForm>
              <form.SubmitButton>{busy ? "Menyimpan…" : "Simpan"}</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
