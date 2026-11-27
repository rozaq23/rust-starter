import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageContainer } from "@/components/layout/page-container";
import { DateTimePicker } from "@/components/date-time-picker";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/clock";
import { PERMISSIONS } from "@/lib/rbac";
import { rangeKeys } from "@/lib/utils";

import type { AnnouncementResponse } from "@/bindings/AnnouncementResponse";

const LEVELS = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Peringatan" },
  { value: "danger", label: "Penting" },
];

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

/** Konten > Pengumuman: banners for everyone or for chosen roles, optionally scheduled. */
export function AnnouncementsPage() {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canManage = can(PERMISSIONS.CORE_ANNOUNCEMENT_MANAGE);
  const list = $api.useQuery("get", "/api/announcements");
  const roles = $api.useQuery("get", "/api/roles", {}, { enabled: canManage });
  const remove = $api.useMutation("delete", "/api/announcements/{id}");
  const [editing, setEditing] = useState<AnnouncementResponse | "new" | null>(null);
  const [toDelete, setToDelete] = useState<AnnouncementResponse | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/announcements"] });
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/announcements/active"] });
  };
  const roleName = (id: string) => roles.data?.find((r) => r.id === id)?.name ?? "peran terhapus";
  const items = list.data ?? [];

  return (
    <PageContainer
      pageTitle="Pengumuman"
      pageDescription="Banner di atas halaman untuk semua pengguna atau peran tertentu, bisa dijadwalkan."
      pageHeaderAction={
        canManage && (
          <Button onClick={() => setEditing("new")}>
            <Plus className="mr-2 size-4" /> Pengumuman baru
          </Button>
        )
      }
    >
      {list.isLoading && rangeKeys(3, "sk").map((k) => <Skeleton key={k} className="mb-2 h-12 w-full" />)}
      {!list.isLoading && items.length === 0 && (
        <EmptyState
          icon={Megaphone}
          title="Belum ada pengumuman"
          description="Pengumuman tampil sebagai banner di atas setiap halaman."
          action={
            canManage && (
              <Button onClick={() => setEditing("new")}>
                <Plus className="mr-2 size-4" /> Pengumuman baru
              </Button>
            )
          }
        />
      )}
      {items.length > 0 && (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Judul</TableHead>
                <TableHead>Untuk</TableHead>
                <TableHead>Jadwal</TableHead>
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="w-24" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((a) => {
                const s = status(a);
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="font-medium">{a.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {LEVELS.find((l) => l.value === a.level)?.label}{a.createdBy ? `, oleh ${a.createdBy}` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {a.roleIds.length === 0 ? "Semua pengguna" : a.roleIds.map(roleName).join(", ")}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {a.startsAt ? formatDateTime(a.startsAt) : "Sekarang"} – {a.endsAt ? formatDateTime(a.endsAt) : "seterusnya"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={s.variant}>{s.label}</Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="size-8" title="Ubah" onClick={() => setEditing(a)}>
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="size-8 text-destructive" title="Hapus" onClick={() => setToDelete(a)}>
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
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
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [level, setLevel] = useState(initial?.level ?? "info");
  const [roleIds, setRoleIds] = useState<string[]>(initial?.roleIds ?? []);
  const [startsAt, setStartsAt] = useState(toLocalInput(initial?.startsAt ?? null));
  const [endsAt, setEndsAt] = useState(toLocalInput(initial?.endsAt ?? null));
  const create = $api.useMutation("post", "/api/announcements");
  const update = $api.useMutation("put", "/api/announcements/{id}");
  const busy = create.isPending || update.isPending;

  const submit = () => {
    const payload = {
      title,
      body: body || null,
      level,
      roleIds,
      startsAt: fromLocalInput(startsAt),
      endsAt: fromLocalInput(endsAt),
    };
    const opts = {
      onSuccess: () => {
        toast.success(initial ? "Pengumuman diperbarui." : "Pengumuman dibuat.");
        onSaved();
      },
      onError: (e: unknown) => toast.error(errorText(e, "Gagal menyimpan.")),
    };
    if (initial) update.mutate({ params: { path: { id: initial.id } }, body: payload }, opts);
    else create.mutate({ body: payload }, opts);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Ubah pengumuman" : "Pengumuman baru"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ann-title">Judul</Label>
            <Input id="ann-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ann-body">Isi (opsional)</Label>
            <Textarea id="ann-body" maxLength={2000} rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ann-level">Jenis</Label>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger id="ann-level" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Untuk peran (kosong = semua pengguna)</Label>
            <div className="flex max-h-32 flex-wrap gap-x-4 gap-y-1.5 overflow-y-auto rounded-md border p-2.5">
              {roles.map((r) => (
                <Label key={r.id} className="font-normal">
                  <Checkbox
                    checked={roleIds.includes(r.id)}
                    onCheckedChange={(c) => setRoleIds((ids) => (c ? [...ids, r.id] : ids.filter((i) => i !== r.id)))}
                  />
                  {r.name}
                </Label>
              ))}
            </div>
          </div>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ann-start">Mulai (kosong = sekarang)</Label>
              <DateTimePicker id="ann-start" value={startsAt} onChange={setStartsAt} placeholder="Sekarang" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ann-end">Selesai (kosong = seterusnya)</Label>
              <DateTimePicker id="ann-end" value={endsAt} onChange={setEndsAt} placeholder="Seterusnya" />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={submit} disabled={busy || title.trim().length < 3}>
            {busy ? "Menyimpan…" : "Simpan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
