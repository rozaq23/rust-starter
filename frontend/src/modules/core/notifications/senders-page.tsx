import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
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

import type { SenderResponse } from "@/bindings/SenderResponse";
import { ChannelIcon, CHANNELS, errorText, PROVIDERS, providerLabel } from "./notify-shared";

const LIST = ["get", "/api/internal/notify/senders"] as const;

/** Notifikasi › Pengirim: Telegram bots, WhatsApp accounts and the SMTP sender. */
export function SendersPage() {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canUpdate = can(PERMISSIONS.NOTIFY_SENDERS_UPDATE);
  const list = $api.useQuery(...LIST);
  const remove = $api.useMutation("delete", "/api/internal/notify/senders/{id}");
  const [editing, setEditing] = useState<SenderResponse | "new" | null>(null);
  const [toDelete, setToDelete] = useState<SenderResponse | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: [...LIST] });
  const items = list.data ?? [];

  const columns: ColumnDef<SenderResponse>[] = [
    {
      id: "nama",
      header: "Nama",
      cell: ({ row: { original: s } }) => (
        <div className="flex items-center gap-3">
          <ChannelIcon channel={s.channel} />
          <div className="grid min-w-0">
            <span className="truncate font-medium">{s.name}</span>
            <span className="truncate text-xs text-muted-foreground">{providerLabel(s.provider)}</span>
          </div>
        </div>
      ),
    },
    {
      id: "pribadi",
      header: "Notifikasi pribadi",
      cell: ({ row: { original: s } }) =>
        s.personal ? <Badge variant="success">Pribadi</Badge> : <span className="text-muted-foreground">—</span>,
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row: { original: s } }) =>
        s.active ? <Badge variant="success">Aktif</Badge> : <Badge variant="muted">Mati</Badge>,
    },
    {
      id: "alamat",
      header: "Dipakai alamat",
      cell: ({ row: { original: s } }) => <span className="tabular-nums">{s.addressCount}</span>,
    },
    ...(canUpdate
      ? [
          {
            id: "aksi",
            header: "",
            cell: ({ row: { original: s } }) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" onClick={() => setEditing(s)}>
                  <Pencil className="size-4" /> Ubah
                </Button>
                {s.provider !== "smtp" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setToDelete(s)}
                  >
                    <Trash2 className="size-4" /> Hapus
                  </Button>
                )}
              </div>
            ),
          } satisfies ColumnDef<SenderResponse>,
        ]
      : []),
  ];

  const createButton = canUpdate ? (
    <Button onClick={() => setEditing("new")}>
      <Plus className="size-4" /> Tambah pengirim
    </Button>
  ) : undefined;

  return (
    <PageContainer
      pageTitle="Pengirim"
      pageDescription="Bot Telegram, akun WhatsApp, dan email yang mengirim notifikasi. Yang bertanda Pribadi mengirim notifikasi untuk satu pengguna ke kontaknya sendiri."
      pageHeaderAction={createButton}
    >
      {!list.isLoading && items.length === 0 ? (
        <EmptyState
          icon={Send}
          title="Belum ada pengirim"
          description="Tambahkan bot Telegram atau akun WhatsApp untuk mengirim notifikasi."
          action={createButton}
        />
      ) : (
        <DataTable
          columns={columns}
          data={items}
          isLoading={list.isLoading}
          getRowId={(s) => s.id}
          disableDefaultRecencySort
        />
      )}

      {editing !== null && (
        <SenderDialog
          sender={editing === "new" ? null : editing}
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
        title="Hapus pengirim?"
        description={`"${toDelete?.name ?? ""}" dan tokennya dihapus. Pengirim yang masih dipakai alamat tidak bisa dihapus.`}
        confirmText="Hapus"
        isLoading={remove.isPending}
        onConfirm={() =>
          toDelete &&
          remove.mutate(
            { params: { path: { id: toDelete.id } } },
            {
              onSuccess: () => {
                toast.success("Pengirim dihapus.");
                setToDelete(null);
                refresh();
              },
              onError: (e: unknown) => toast.error(errorText(e, "Gagal menghapus pengirim.")),
            },
          )
        }
      />
    </PageContainer>
  );
}

const senderSchema = (hasSecret: boolean) =>
  z
    .object({
      name: z.string().trim().min(2, "Nama minimal 2 karakter."),
      provider: z.string(),
      phoneNumberId: z.string(),
      baseUrl: z.string(),
      username: z.string(),
      deviceId: z.string(),
      secret: z.string(),
      personal: z.boolean(),
      active: z.boolean(),
    })
    .superRefine((v, ctx) => {
      const needsToken = ["telegram", "fonnte", "meta"].includes(v.provider);
      if (needsToken && !hasSecret && !v.secret.trim()) {
        ctx.addIssue({ code: "custom", path: ["secret"], message: "Token wajib diisi." });
      }
      if (v.provider === "meta" && !v.phoneNumberId.trim()) {
        ctx.addIssue({ code: "custom", path: ["phoneNumberId"], message: "Phone number ID wajib diisi." });
      }
      // Only fields the chosen provider shows are checked (and sent, see `onlyFor`).
      const url = v.baseUrl.trim();
      const urlShown = v.provider === "gowa" || v.provider === "telegram";
      if (urlShown && (v.provider === "gowa" || url) && !/^https?:\/\//.test(url)) {
        ctx.addIssue({ code: "custom", path: ["baseUrl"], message: "Diawali http:// atau https://." });
      }
    });

/** The form's values with the fields another provider would use emptied. */
function onlyFor<T extends { provider: string; phoneNumberId: string; baseUrl: string; username: string; deviceId: string; secret: string }>(
  v: T,
): T {
  const p = v.provider;
  return {
    ...v,
    phoneNumberId: p === "meta" ? v.phoneNumberId : "",
    baseUrl: p === "gowa" || p === "telegram" ? v.baseUrl : "",
    username: p === "gowa" ? v.username : "",
    deviceId: p === "gowa" ? v.deviceId : "",
    secret: p === "smtp" ? "" : v.secret,
  };
}

function SenderDialog({
  sender,
  onClose,
  onSaved,
}: {
  sender: SenderResponse | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const create = $api.useMutation("post", "/api/internal/notify/senders");
  const update = $api.useMutation("put", "/api/internal/notify/senders/{id}");
  const isSmtp = sender?.provider === "smtp";
  const form = useAppForm({
    defaultValues: {
      name: sender?.name ?? "",
      provider: sender?.provider ?? "telegram",
      phoneNumberId: sender?.phoneNumberId ?? "",
      baseUrl: sender?.baseUrl ?? "",
      username: sender?.username ?? "",
      deviceId: sender?.deviceId ?? "",
      secret: "",
      personal: sender?.personal ?? false,
      active: sender?.active ?? true,
    },
    validators: { onSubmit: senderSchema(sender?.hasSecret ?? false) },
    onSubmit: async ({ value: raw }) => {
      const value = onlyFor(raw);
      try {
        if (sender) {
          await update.mutateAsync({ params: { path: { id: sender.id } }, body: value });
        } else {
          await create.mutateAsync({ body: value });
        }
      } catch (e) {
        toast.error(errorText(e, "Gagal menyimpan pengirim."));
        return;
      }
      toast.success("Pengirim disimpan.");
      onSaved();
    },
  });
  const secretHint = sender?.hasSecret ? "Tersimpan. Kosongkan untuk tidak mengubah." : undefined;
  const providers = PROVIDERS.filter((p) => (isSmtp ? p.value === "smtp" : p.value !== "smtp")).map((p) => ({
    value: p.value,
    label: p.label,
    group: CHANNELS[p.channel].label,
  }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form noValidate onSubmit={submitHandler(form)} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{sender ? "Ubah pengirim" : "Tambah pengirim"}</DialogTitle>
            <DialogDescription>Token disimpan di server dan tidak pernah ditampilkan lagi.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <form.AppField name="name">
              {(f) => <f.TextField label="Nama" required placeholder="mis. Bot Ops" maxLength={100} />}
            </form.AppField>
            <form.AppField name="provider">
              {(f) => <f.SelectField label="Penyedia" options={providers} disabled={isSmtp || sender !== null} />}
            </form.AppField>
          </div>
          <form.Subscribe selector={(s) => s.values.provider}>
            {(provider) => (
              <div className="grid gap-3">
                {provider === "smtp" && (
                  <p className="text-sm text-muted-foreground">
                    Memakai server di Pengaturan › Email. Tidak ada isian lain di sini.
                  </p>
                )}
                {provider === "meta" && (
                  <p className="text-sm text-muted-foreground">
                    Meta hanya mengizinkan pesan bebas 24 jam setelah penerima membalas, jadi pengirim ini hanya untuk
                    notifikasi pribadi.
                  </p>
                )}
                {provider === "gowa" && (
                  <>
                    <form.AppField name="baseUrl">
                      {(f) => <f.TextField label="Alamat server GOWA" required placeholder="http://gowa:3000" />}
                    </form.AppField>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <form.AppField name="username">
                        {(f) => <f.TextField label="Username basic auth" autoComplete="off" />}
                      </form.AppField>
                      <form.AppField name="secret">
                        {(f) => (
                          <f.TextField label="Password basic auth" type="password" autoComplete="new-password" description={secretHint} />
                        )}
                      </form.AppField>
                    </div>
                    <form.AppField name="deviceId">
                      {(f) => (
                        <f.TextField
                          label="Device ID"
                          description="Isi bila server GOWA memegang lebih dari satu nomor (header X-Device-Id)."
                        />
                      )}
                    </form.AppField>
                  </>
                )}
                {(provider === "telegram" || provider === "fonnte" || provider === "meta") && (
                  <form.AppField name="secret">
                    {(f) => (
                      <f.TextField
                        label={provider === "telegram" ? "Token bot (dari @BotFather)" : "Token"}
                        type="password"
                        autoComplete="new-password"
                        required={!sender?.hasSecret}
                        description={secretHint}
                      />
                    )}
                  </form.AppField>
                )}
                {provider === "meta" && (
                  <form.AppField name="phoneNumberId">
                    {(f) => <f.TextField label="Phone number ID" required />}
                  </form.AppField>
                )}
                {provider === "telegram" && (
                  <form.AppField name="baseUrl">
                    {(f) => (
                      <f.TextField
                        label="Server Bot API sendiri"
                        placeholder="https://api.telegram.org"
                        description="Kosongkan untuk server Telegram biasa."
                      />
                    )}
                  </form.AppField>
                )}
              </div>
            )}
          </form.Subscribe>
          <div className="grid gap-3 rounded-md border p-3">
            <form.AppField name="personal">
              {(f) => (
                <f.SwitchField
                  label="Pakai untuk notifikasi pribadi"
                  description="Mengirim notifikasi untuk satu pengguna ke kontaknya sendiri. Hanya satu per saluran."
                />
              )}
            </form.AppField>
            <form.AppField name="active">
              {(f) => <f.SwitchField label="Aktif" description="Pengirim yang mati tidak mengirim apa pun." />}
            </form.AppField>
          </div>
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
