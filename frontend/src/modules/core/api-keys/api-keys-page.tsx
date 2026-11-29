import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Plus, TriangleAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/confirm-dialog";
import type { ColumnDef } from "@/components/data-table/column-def";
import { DataTable } from "@/components/data-table/data-table";
import { RequiredMark } from "@/components/field-label";
import { FieldErrors, submitHandler, useAppForm } from "@/components/form";
import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/clock";

import type { ApiKeyResponse } from "@/bindings/ApiKeyResponse";
import type { ApiScope } from "@/bindings/ApiScope";

const EXPIRY = [
  { value: "30", label: "30 hari" },
  { value: "90", label: "90 hari" },
  { value: "365", label: "1 tahun" },
  { value: "never", label: "Tidak kedaluwarsa" },
];
// A key this close to its end gets flagged so it can be replaced before scripts break.
const SOON_DAYS = 14;
const errorText = (e: unknown, fallback: string) => (e instanceof ApiClientError ? e.userMessage : fallback);

function Status({ k }: { k: ApiKeyResponse }) {
  if (k.expired) return <Badge variant="danger">Kedaluwarsa</Badge>;
  const days = k.expiresAt ? Math.ceil((new Date(k.expiresAt).getTime() - Date.now()) / 86_400_000) : null;
  if (days !== null && days <= SOON_DAYS) return <Badge variant="warning">Sisa {days} hari</Badge>;
  return <Badge variant="success">Aktif</Badge>;
}

/** Sistem > API keys: the signed-in user's keys for scripts and integrations. */
export function ApiKeysPage() {
  const queryClient = useQueryClient();
  const list = $api.useQuery("get", "/api/internal/api-keys");
  const scopes = $api.useQuery("get", "/api/internal/api-keys/scopes");
  const describe = (s: string) => scopes.data?.find((x) => x.scope === s)?.description ?? s;
  const remove = $api.useMutation("delete", "/api/internal/api-keys/{id}");
  const [creating, setCreating] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ApiKeyResponse | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/api-keys"] });
  const items = list.data ?? [];

  const columns: ColumnDef<ApiKeyResponse>[] = [
    {
      id: "nama",
      header: "Nama",
      cell: ({ row: { original: k } }) => (
        <div className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <KeyRound className="size-4" />
          </span>
          <div className="grid min-w-0">
            <span className="truncate font-medium">{k.name}</span>
            <code className="truncate text-xs text-muted-foreground">{k.hint}</code>
          </div>
        </div>
      ),
    },
    { id: "status", header: "Status", cell: ({ row: { original: k } }) => <Status k={k} /> },
    {
      id: "akses",
      header: "Akses",
      cell: ({ row: { original: k } }) =>
        k.scopes.length === 0 ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="danger" className="cursor-default">
                Tidak ada akses
              </Badge>
            </TooltipTrigger>
            <TooltipContent>Izin lama key ini tidak berlaku di API publik. Cabut lalu buat key baru.</TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex flex-wrap gap-1">
            {k.scopes.map((s) => (
              <Tooltip key={s}>
                <TooltipTrigger asChild>
                  <Badge variant="muted" className="cursor-default font-mono">
                    {s}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>{describe(s)}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        ),
    },
    {
      id: "berlaku",
      header: "Berlaku sampai",
      cell: ({ row: { original: k } }) => (
        <span className="whitespace-nowrap">{k.expiresAt ? formatDateTime(k.expiresAt, false) : "Selamanya"}</span>
      ),
    },
    {
      id: "dipakai",
      header: "Terakhir dipakai",
      cell: ({ row: { original: k } }) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {k.lastUsedAt ? formatDateTime(k.lastUsedAt) : "Belum pernah"}
        </span>
      ),
    },
    {
      id: "aksi",
      header: "",
      cell: ({ row: { original: k } }) => (
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={() => setToDelete(k)}
        >
          <Trash2 className="size-4" /> Cabut
        </Button>
      ),
    },
  ];

  const createButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus className="size-4" /> Buat key
    </Button>
  );

  return (
    <PageContainer
      pageTitle="API keys"
      pageDescription="Akses ke API publik untuk sistem lain, seperti HRIS. Key bertindak atas nama Anda, hanya dengan akses yang dipilih."
      pageHeaderAction={createButton}
    >
      {!list.isLoading && items.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="Belum ada API key"
          description="Buat key untuk integrasi; key hanya ditampilkan sekali saat dibuat."
          action={createButton}
        />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <DataTable columns={columns} data={items} isLoading={list.isLoading} getRowId={(k) => k.id} disableDefaultRecencySort />
          <UsageCard scopes={scopes.data ?? []} />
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

      <SecretDialog secret={secret} onClose={() => setSecret(null)} />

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

/** How another system uses a key, and what a key can never do. */
function UsageCard({ scopes }: { scopes: ApiScope[] }) {
  return (
    <Card className="gap-0 py-0 shadow-(--shadow-card) xl:sticky xl:top-20">
      <CardHeader className="border-b py-4 [.border-b]:pb-4">
        <CardTitle className="text-sm">Cara memakai</CardTitle>
        <CardDescription className="text-xs">Kirim key di header setiap permintaan.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 p-5">
        <pre className="overflow-x-auto rounded-md border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
          {`curl ${window.location.origin}/api/v1/users \\\n  -H "Authorization: Bearer sk_…"`}
        </pre>
        {scopes.length > 0 && (
          <dl className="grid gap-2 text-xs">
            {scopes.map((s) => (
              <div key={s.scope} className="grid gap-0.5">
                <dt>
                  <code className="font-mono">{s.scope}</code>
                </dt>
                <dd className="text-muted-foreground">{s.description}</dd>
              </div>
            ))}
          </dl>
        )}
        <ul className="grid list-disc gap-2 pl-4 text-xs text-muted-foreground">
          <li>Key hanya berlaku di alamat /api/v1, tidak untuk halaman aplikasi ini.</li>
          <li>Akses key tidak bisa melebihi izin Anda sendiri.</li>
          <li>Key yang dicabut atau kedaluwarsa langsung ditolak.</li>
        </ul>
      </CardContent>
    </Card>
  );
}

function SecretDialog({ secret, onClose }: { secret: string | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard
      .writeText(secret ?? "")
      .then(() => setCopied(true))
      .catch(() => toast.error("Gagal menyalin. Pilih teksnya lalu salin manual."));

  return (
    <Dialog
      open={secret !== null}
      onOpenChange={(o) => {
        if (o) return;
        setCopied(false);
        onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Key siap dipakai</DialogTitle>
          <DialogDescription>Salin key ini ke sistem yang akan memakainya.</DialogDescription>
        </DialogHeader>
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>Hanya ditampilkan sekali</AlertTitle>
          <AlertDescription>Setelah dialog ini ditutup, key tidak bisa dilihat lagi. Kalau hilang, buat key baru.</AlertDescription>
        </Alert>
        <div className="flex items-center gap-2 rounded-md border bg-muted/50 p-1.5 pl-3">
          <code className="min-w-0 flex-1 break-all text-xs">{secret}</code>
          <Button type="button" size="sm" variant={copied ? "outline" : "default"} onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? "Tersalin" : "Salin"}
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => (setCopied(false), onClose())}>
            Sudah saya simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const createKeySchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  expiry: z.string(),
  scopes: z.array(z.string()).min(1, "Pilih minimal satu akses."),
});

function CreateKeyDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (secret: string) => void }) {
  const scopes = $api.useQuery("get", "/api/internal/api-keys/scopes");
  const create = $api.useMutation("post", "/api/internal/api-keys");
  const form = useAppForm({
    defaultValues: { name: "", expiry: "90", scopes: [] as string[] },
    validators: { onSubmit: createKeySchema },
    onSubmit: async ({ value }) => {
      let secret: string;
      try {
        const data = await create.mutateAsync({
          body: {
            name: value.name,
            scopes: value.scopes,
            expiresInDays: value.expiry === "never" ? null : Number(value.expiry),
          },
        });
        secret = data.secret;
      } catch (e) {
        toast.error(errorText(e, "Gagal membuat key."));
        return;
      }
      onCreated(secret);
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <form noValidate onSubmit={submitHandler(form)} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Buat API key</DialogTitle>
            <DialogDescription>Pilih akses seperlunya saja; key tidak bisa melebihi izin Anda sendiri.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <form.AppField name="name">
              {(f) => <f.TextField label="Nama" required placeholder="mis. Sinkron HRIS" maxLength={60} />}
            </form.AppField>
            <form.AppField name="expiry">{(f) => <f.SelectField label="Masa berlaku" options={EXPIRY} />}</form.AppField>
          </div>
          <form.AppField name="scopes">
            {(field) => (
              <div className="grid gap-1.5">
                <Label>
                  Akses
                  <RequiredMark />
                </Label>
                <div className="grid divide-y rounded-md border">
                  {(scopes.data ?? []).map((s) => {
                    const id = `scope-${s.scope}`;
                    return (
                      <div key={s.scope} className="flex items-start gap-3 p-3">
                        <Checkbox
                          id={id}
                          className="mt-0.5"
                          checked={field.state.value.includes(s.scope)}
                          disabled={!s.allowed}
                          onCheckedChange={(on) => {
                            const rest = field.state.value.filter((x) => x !== s.scope);
                            field.handleChange(on === true ? [...rest, s.scope] : rest);
                            field.handleBlur();
                          }}
                        />
                        <Label htmlFor={id} className="grid gap-0.5 font-normal">
                          <span className={s.allowed ? undefined : "text-muted-foreground"}>{s.description}</span>
                          <span className="text-xs text-muted-foreground">
                            <code className="font-mono">{s.scope}</code>
                            {!s.allowed && ", Anda sendiri tidak punya izin ini."}
                          </span>
                        </Label>
                      </div>
                    );
                  })}
                </div>
                <FieldErrors />
              </div>
            )}
          </form.AppField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <form.AppForm>
              <form.SubmitButton>{create.isPending ? "Membuat…" : "Buat key"}</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
