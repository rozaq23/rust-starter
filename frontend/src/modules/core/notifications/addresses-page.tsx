import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AtSign, Pencil, Plus, SendHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/confirm-dialog";
import type { ColumnDef } from "@/components/data-table/column-def";
import { DataTable } from "@/components/data-table/data-table";
import { submitHandler, useAppForm } from "@/components/form";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";

import type { AddressResponse } from "@/bindings/AddressResponse";
import type { SenderResponse } from "@/bindings/SenderResponse";
import { ChannelIcon, CHANNELS, errorText, providerLabel } from "./notify-shared";

const LIST = ["get", "/api/internal/notify/addresses"] as const;

const TARGET_HELP: Record<string, { label: string; placeholder: string; description: string }> = {
  telegram: {
    label: "Chat ID atau @channel",
    placeholder: "-1001234567890",
    description: "ID chat, grup (diawali -100) atau @nama_channel. Bot harus sudah ada di grup atau jadi admin channel.",
  },
  whatsapp: {
    label: "Nomor atau ID grup",
    placeholder: "6281234567890",
    description: "Nomor dengan kode negara, atau ID grup seperti 120363…@g.us.",
  },
  email: { label: "Alamat email", placeholder: "tim@contoh.com", description: "Satu alamat; pakai alamat milis untuk banyak orang." },
};

/** Notifikasi › Alamat: where team notifications go. */
export function AddressesPage() {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canUpdate = can(PERMISSIONS.NOTIFY_ADDRESSES_UPDATE);
  const list = $api.useQuery(...LIST);
  const remove = $api.useMutation("delete", "/api/internal/notify/addresses/{id}");
  const test = $api.useMutation("post", "/api/internal/notify/addresses/{id}/test");
  const [editing, setEditing] = useState<AddressResponse | "new" | null>(null);
  const [toDelete, setToDelete] = useState<AddressResponse | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: [...LIST] });
  const items = list.data ?? [];

  const sendTest = (a: AddressResponse) =>
    test.mutate(
      { params: { path: { id: a.id } } },
      {
        onSuccess: (r) => (r.ok ? toast.success(r.message) : toast.error(`${r.channel}: ${r.message}`)),
        onError: (e: unknown) => toast.error(errorText(e, "Uji kirim gagal.")),
      },
    );

  const columns: ColumnDef<AddressResponse>[] = [
    {
      id: "nama",
      header: "Nama",
      cell: ({ row: { original: a } }) => (
        <div className="flex items-center gap-3">
          <ChannelIcon channel={a.channel} />
          <div className="grid min-w-0">
            <span className="truncate font-medium">{a.name}</span>
            <span className="truncate text-xs text-muted-foreground">lewat {a.senderName}</span>
          </div>
        </div>
      ),
    },
    {
      id: "tujuan",
      header: "Tujuan",
      cell: ({ row: { original: a } }) => (
        <div className="grid">
          <code className="truncate text-xs">{a.target}</code>
          {a.threadId && <span className="text-xs text-muted-foreground">Topik {a.threadId}</span>}
        </div>
      ),
    },
    {
      id: "kejadian",
      header: "Kejadian",
      cell: ({ row: { original: a } }) =>
        a.events.length ? (
          <span className="tabular-nums">{a.events.length}</span>
        ) : (
          <span className="text-muted-foreground">Belum ada</span>
        ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row: { original: a } }) =>
        a.active ? <Badge variant="success">Aktif</Badge> : <Badge variant="muted">Mati</Badge>,
    },
    ...(canUpdate
      ? [
          {
            id: "aksi",
            header: "",
            cell: ({ row: { original: a } }) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" disabled={test.isPending} onClick={() => sendTest(a)}>
                  <SendHorizontal className="size-4" /> Uji kirim
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setEditing(a)}>
                  <Pencil className="size-4" /> Ubah
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setToDelete(a)}
                >
                  <Trash2 className="size-4" /> Hapus
                </Button>
              </div>
            ),
          } satisfies ColumnDef<AddressResponse>,
        ]
      : []),
  ];

  const createButton = canUpdate ? (
    <Button onClick={() => setEditing("new")}>
      <Plus className="size-4" /> Tambah alamat
    </Button>
  ) : undefined;

  return (
    <PageContainer
      pageTitle="Alamat"
      pageDescription="Ke mana notifikasi tim dikirim: grup atau topik Telegram, grup WhatsApp, atau email. Pilih kejadiannya di Aturan."
      pageHeaderAction={createButton}
    >
      {!list.isLoading && items.length === 0 ? (
        <EmptyState
          icon={AtSign}
          title="Belum ada alamat"
          description="Tambahkan grup Telegram, grup WhatsApp, atau email tim yang menerima notifikasi."
          action={createButton}
        />
      ) : (
        <DataTable columns={columns} data={items} isLoading={list.isLoading} getRowId={(a) => a.id} disableDefaultRecencySort />
      )}

      {editing !== null && (
        <AddressDialog
          address={editing === "new" ? null : editing}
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
        title="Hapus alamat?"
        description={`"${toDelete?.name ?? ""}" tidak menerima notifikasi lagi, dan aturannya ikut terhapus.`}
        confirmText="Hapus"
        isLoading={remove.isPending}
        onConfirm={() =>
          toDelete &&
          remove.mutate(
            { params: { path: { id: toDelete.id } } },
            {
              onSuccess: () => {
                toast.success("Alamat dihapus.");
                setToDelete(null);
                refresh();
              },
              onError: (e: unknown) => toast.error(errorText(e, "Gagal menghapus alamat.")),
            },
          )
        }
      />
    </PageContainer>
  );
}

const addressSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  senderId: z.string().min(1, "Pilih pengirim."),
  target: z.string().trim().min(1, "Tujuan wajib diisi."),
  threadId: z.string().regex(/^\d*$/, "ID topik berupa angka."),
  active: z.boolean(),
});

function AddressDialog({
  address,
  onClose,
  onSaved,
}: {
  address: AddressResponse | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const senders = $api.useQuery("get", "/api/internal/notify/senders");
  const create = $api.useMutation("post", "/api/internal/notify/addresses");
  const update = $api.useMutation("put", "/api/internal/notify/addresses/{id}");
  // Meta cannot start a conversation, so it never serves a team address.
  const usable = (senders.data ?? []).filter((s) => s.provider !== "meta");
  const senderOf = (id: string): SenderResponse | undefined => usable.find((s) => s.id === id);
  const form = useAppForm({
    defaultValues: {
      name: address?.name ?? "",
      senderId: address?.senderId ?? "",
      target: address?.target ?? "",
      threadId: address?.threadId ?? "",
      active: address?.active ?? true,
    },
    validators: { onSubmit: addressSchema },
    onSubmit: async ({ value }) => {
      const body = { ...value, threadId: value.threadId.trim() || null };
      try {
        if (address) {
          await update.mutateAsync({ params: { path: { id: address.id } }, body });
        } else {
          await create.mutateAsync({ body });
        }
      } catch (e) {
        toast.error(errorText(e, "Gagal menyimpan alamat."));
        return;
      }
      toast.success("Alamat disimpan.");
      onSaved();
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form noValidate onSubmit={submitHandler(form)} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{address ? "Ubah alamat" : "Tambah alamat"}</DialogTitle>
            <DialogDescription>Pengirim menentukan salurannya; Meta Cloud API tidak bisa dipakai untuk tim.</DialogDescription>
          </DialogHeader>
          <form.AppField name="name">
            {(f) => <f.TextField label="Nama" required placeholder="mis. Developer / Backup" maxLength={100} />}
          </form.AppField>
          <form.AppField name="senderId">
            {(f) => (
              <f.SelectField
                label="Pengirim"
                required
                placeholder="Pilih pengirim"
                options={usable.map((s) => ({
                  value: s.id,
                  label: `${s.name} (${providerLabel(s.provider)})${s.active ? "" : ", mati"}`,
                  group: CHANNELS[s.channel]?.label,
                }))}
              />
            )}
          </form.AppField>
          <form.Subscribe selector={(s) => senderOf(s.values.senderId)?.channel ?? ""}>
            {(channel) =>
              channel && (
                <div className="grid gap-3">
                  <form.AppField name="target">
                    {(f) => <f.TextField required {...TARGET_HELP[channel]} />}
                  </form.AppField>
                  {channel === "telegram" && (
                    <form.AppField name="threadId">
                      {(f) => (
                        <f.TextField
                          label="ID topik"
                          inputMode="numeric"
                          placeholder="mis. 42"
                          description="Isi bila grup memakai topik; angka terakhir di tautan pesan topik itu."
                        />
                      )}
                    </form.AppField>
                  )}
                </div>
              )
            }
          </form.Subscribe>
          <form.AppField name="active">
            {(f) => <f.SwitchField label="Aktif" description="Alamat yang mati tidak menerima notifikasi." />}
          </form.AppField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <form.AppForm>
              <form.SubmitButton>Simpan</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
