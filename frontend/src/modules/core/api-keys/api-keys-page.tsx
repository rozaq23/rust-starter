import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/clock";
import { rangeKeys } from "@/lib/utils";

import type { ApiKeyResponse } from "@/bindings/ApiKeyResponse";

const EXPIRY = [
  { value: "30", label: "30 hari" },
  { value: "90", label: "90 hari" },
  { value: "365", label: "1 tahun" },
  { value: "never", label: "Tidak kedaluwarsa" },
];
const errorText = (e: unknown, fallback: string) => (e instanceof ApiClientError ? e.userMessage : fallback);

/** Sistem > API keys: the signed-in user's keys for scripts and integrations. */
export function ApiKeysPage() {
  const queryClient = useQueryClient();
  const list = $api.useQuery("get", "/api/api-keys");
  const remove = $api.useMutation("delete", "/api/api-keys/{id}");
  const [creating, setCreating] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ApiKeyResponse | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["get", "/api/api-keys"] });
  const items = list.data ?? [];

  return (
    <PageContainer
      pageTitle="API keys"
      pageDescription="Untuk skrip dan sistem lain: kirim header Authorization: Bearer <key>. Key bertindak atas nama Anda, hanya dengan izin yang dipilih."
      pageHeaderAction={
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-2 size-4" /> Buat key
        </Button>
      }
    >
      {list.isLoading && rangeKeys(3, "sk").map((k) => <Skeleton key={k} className="mb-2 h-12 w-full" />)}
      {!list.isLoading && items.length === 0 && (
        <EmptyState
          icon={KeyRound}
          title="Belum ada API key"
          description="Buat key untuk integrasi; key hanya ditampilkan sekali saat dibuat."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus className="mr-2 size-4" /> Buat key
            </Button>
          }
        />
      )}
      {items.length > 0 && (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead>Izin</TableHead>
                <TableHead>Kedaluwarsa</TableHead>
                <TableHead>Terakhir dipakai</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((k) => (
                <TableRow key={k.id}>
                  <TableCell>
                    <div className="font-medium">{k.name}</div>
                    <code className="text-xs text-muted-foreground">{k.hint}</code>
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <div className="flex flex-wrap gap-1">
                      {k.permissionKeys.map((p) => (
                        <Badge key={p} variant="outline" className="font-mono text-[10px]">
                          {p}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {k.expired ? (
                      <Badge variant="destructive">Kedaluwarsa</Badge>
                    ) : k.expiresAt ? (
                      formatDateTime(k.expiresAt, false)
                    ) : (
                      "Tidak pernah"
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {k.lastUsedAt ? formatDateTime(k.lastUsedAt) : "Belum pernah"}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="size-8 text-destructive" title="Cabut" onClick={() => setToDelete(k)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {creating && (
        <CreateKeyDialog
          onClose={() => setCreating(false)}
          onCreated={(s) => {
            setCreating(false);
            setSecret(s);
            refresh();
          }}
        />
      )}

      <Dialog open={secret !== null} onOpenChange={(o) => !o && setSecret(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Salin key Anda sekarang</DialogTitle>
            <DialogDescription>Key ini tidak akan ditampilkan lagi. Simpan di tempat aman (mis. secret manager).</DialogDescription>
          </DialogHeader>
          <code className="block break-all rounded-md border bg-muted/50 p-3 text-xs">{secret}</code>
          <DialogFooter>
            <Button
              onClick={() =>
                navigator.clipboard
                  .writeText(secret ?? "")
                  .then(() => toast.success("Key disalin."))
                  .catch(() => toast.error("Gagal menyalin."))
              }
            >
              <Copy className="mr-2 size-4" /> Salin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Cabut API key?"
        description={`Sistem yang memakai "${toDelete?.name ?? ""}" langsung tidak bisa mengakses API lagi.`}
        confirmText="Cabut"
        isLoading={remove.isPending}
        onConfirm={() =>
          toDelete &&
          remove.mutate(
            { params: { path: { id: toDelete.id } } },
            {
              onSuccess: () => {
                toast.success("API key dicabut.");
                setToDelete(null);
                refresh();
              },
              onError: (e: unknown) => toast.error(errorText(e, "Gagal mencabut key.")),
            },
          )
        }
      />
    </PageContainer>
  );
}

function CreateKeyDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (secret: string) => void }) {
  const mine = $api.useQuery("get", "/api/me/permissions");
  const create = $api.useMutation("post", "/api/api-keys");
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("90");
  const [picked, setPicked] = useState<string[]>([]);
  const available = mine.data?.permissions ?? [];

  const submit = () =>
    create.mutate(
      { body: { name, permissionKeys: picked, expiresInDays: expiry === "never" ? null : Number(expiry) } },
      {
        onSuccess: (data) => onCreated(data.secret),
        onError: (e: unknown) => toast.error(errorText(e, "Gagal membuat key.")),
      },
    );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Buat API key</DialogTitle>
          <DialogDescription>Pilih izin seperlunya saja; key tidak bisa melebihi izin Anda sendiri.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="key-name">Nama</Label>
            <Input id="key-name" placeholder="mis. Sinkron HRIS" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="key-expiry">Masa berlaku</Label>
            <Select value={expiry} onValueChange={setExpiry}>
              <SelectTrigger id="key-expiry" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPIRY.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label>Izin{picked.length > 0 ? ` (${picked.length} dipilih)` : ""}</Label>
            <div className="grid max-h-56 gap-1.5 overflow-y-auto rounded-md border p-2.5 sm:grid-cols-2">
              {mine.isLoading && <Skeleton className="h-5 w-full" />}
              {available.map((p) => (
                <Label key={p} className="font-mono text-xs font-normal">
                  <Checkbox
                    checked={picked.includes(p)}
                    onCheckedChange={(c) => setPicked((s) => (c ? [...s, p] : s.filter((x) => x !== p)))}
                  />
                  {p}
                </Label>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={submit} disabled={create.isPending || name.trim().length < 2 || picked.length === 0}>
            {create.isPending ? "Membuat…" : "Buat key"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
