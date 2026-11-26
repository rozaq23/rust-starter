import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, HardDrive, Mail, Palette, RotateCcw, Save, Send, Settings2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { PageContainer } from "@/components/layout/page-container";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { PERMISSIONS } from "@/lib/rbac";
import { cn, rangeKeys } from "@/lib/utils";

import type { SettingField } from "@/bindings/SettingField";
import { MediaPicker } from "./media-picker";
import type { LucideIcon } from "lucide-react";

type Value = string | number | boolean;

const GROUP_ICONS: Record<string, LucideIcon> = {
  general: Settings2,
  security: ShieldCheck,
  display: Palette,
  email: Mail,
  storage: HardDrive,
  notifications: Bell,
};

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

/** One settings group (`section` = group key, e.g. "general"); its fields are saved together. */
export function SettingsPage({ section }: { section: string }) {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canUpdate = can(PERMISSIONS.CORE_SETTING_UPDATE);
  const page = $api.useQuery("get", "/api/settings");
  const save = $api.useMutation("put", "/api/settings");
  const testEmail = $api.useMutation("post", "/api/settings/email/test");
  const testStorage = $api.useMutation("post", "/api/settings/storage/test");
  const testNotifications = $api.useMutation("post", "/api/settings/notifications/test");

  const group = page.data?.groups.find((g) => g.key === section);

  // The server's values for this group, flattened to `group.key → value`.
  const saved = useMemo(() => {
    const map: Record<string, Value> = {};
    for (const field of group?.fields ?? []) map[field.id] = field.value;
    return map;
  }, [group]);

  const [draft, setDraft] = useState<Record<string, Value>>({});
  useEffect(() => setDraft(saved), [saved]);

  const changed = Object.keys(draft).filter((id) => draft[id] !== saved[id]);
  const set = (id: string, value: Value) => setDraft((d) => ({ ...d, [id]: value }));

  const handleSave = () => {
    const values = Object.fromEntries(changed.map((id) => [id, draft[id]]));
    save.mutate(
      { body: { values } },
      {
        onSuccess: () => {
          // Prefix match: also covers the page's own query, whatever its init key looks like.
          void queryClient.invalidateQueries({ queryKey: ["get", "/api/settings"] });
          // The app name, time zone and date format are read everywhere through this one.
          void queryClient.invalidateQueries({ queryKey: ["get", "/api/settings/public"] });
          void queryClient.invalidateQueries({ queryKey: ["get", "/api/me/profile"] });
          toast.success("Pengaturan disimpan.");
        },
        onError: (e: unknown) =>
          toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal menyimpan pengaturan."),
      },
    );
  };

  return (
    <PageContainer
      pageTitle={group?.label ?? "Pengaturan"}
      pageDescription={
        canUpdate
          ? "Berlaku untuk seluruh aplikasi dan semua pengguna."
          : "Anda hanya dapat melihat pengaturan ini."
      }
      pageHeaderAction={
        canUpdate && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setDraft(saved)}
              disabled={changed.length === 0 || save.isPending}
            >
              <RotateCcw className="mr-2 size-4" /> Batalkan
            </Button>
            <Button onClick={handleSave} disabled={changed.length === 0 || save.isPending}>
              <Save className="mr-2 size-4" />
              {save.isPending
                ? "Menyimpan…"
                : changed.length > 0
                  ? `Simpan (${changed.length})`
                  : "Simpan"}
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {page.isLoading &&
          rangeKeys(2, "sk").map((k) => <Skeleton key={k} className="h-48 w-full" />)}

        {page.data && !group && (
          <p className="text-sm text-muted-foreground">Bagian pengaturan tidak ditemukan.</p>
        )}

        {group && (
          <SectionCard
            icon={GROUP_ICONS[group.key] ?? Settings2}
            title={group.label}
            bodyClassName="divide-y p-0"
            action={
              group.key === "email" && canUpdate ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={changed.length > 0 || testEmail.isPending}
                  title={changed.length > 0 ? "Simpan perubahan terlebih dahulu" : undefined}
                  onClick={() =>
                    testEmail.mutate(
                      {},
                      {
                        onSuccess: (data) => toast.success(`Email uji dikirim ke ${data.sentTo}.`),
                        onError: (e: unknown) =>
                          toast.error(e instanceof ApiClientError ? e.userMessage : "Email uji gagal dikirim."),
                      },
                    )
                  }
                >
                  <Send className="mr-2 size-4" />
                  {testEmail.isPending ? "Mengirim…" : "Kirim email uji"}
                </Button>
              ) : group.key === "storage" && canUpdate ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={changed.length > 0 || testStorage.isPending}
                  title={changed.length > 0 ? "Simpan perubahan terlebih dahulu" : undefined}
                  onClick={() =>
                    testStorage.mutate(
                      {},
                      {
                        onSuccess: (data) =>
                          toast.success(data.driver === "s3" ? "Bucket S3 bisa ditulis dan dibaca." : "Folder penyimpanan server bisa ditulis."),
                        onError: (e: unknown) =>
                          toast.error(e instanceof ApiClientError ? e.userMessage : "Uji penyimpanan gagal."),
                      },
                    )
                  }
                >
                  <HardDrive className="mr-2 size-4" />
                  {testStorage.isPending ? "Menguji…" : "Uji koneksi"}
                </Button>
              ) : group.key === "notifications" && canUpdate ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={changed.length > 0 || testNotifications.isPending}
                  title={changed.length > 0 ? "Simpan perubahan terlebih dahulu" : "Kirim notifikasi uji ke akun Anda"}
                  onClick={() =>
                    testNotifications.mutate(
                      {},
                      {
                        onSuccess: (results) => {
                          void queryClient.invalidateQueries({ queryKey: ["get", "/api/notifications"] });
                          for (const r of results) {
                            const show = r.ok ? toast.success : toast.error;
                            show(`${r.channel}: ${r.message}`);
                          }
                        },
                        onError: (e: unknown) =>
                          toast.error(e instanceof ApiClientError ? e.userMessage : "Uji notifikasi gagal."),
                      },
                    )
                  }
                >
                  <Bell className="mr-2 size-4" />
                  {testNotifications.isPending ? "Mengirim…" : "Kirim notifikasi uji"}
                </Button>
              ) : undefined
            }
          >
            {group.fields.map((field) => (
              <FieldRow
                key={field.id}
                field={field}
                value={draft[field.id] ?? field.value}
                changed={draft[field.id] !== undefined && draft[field.id] !== saved[field.id]}
                disabled={!canUpdate || save.isPending}
                onChange={(v) => set(field.id, v)}
              />
            ))}
          </SectionCard>
        )}
      </div>
    </PageContainer>
  );
}

function FieldRow({
  field,
  value,
  changed,
  disabled,
  onChange,
}: {
  field: SettingField;
  value: Value;
  changed: boolean;
  disabled: boolean;
  onChange: (value: Value) => void;
}) {
  const inputId = `setting-${field.id}`;
  // A secret's value is never sent back, so it has no visible default to return to.
  const isDefault = field.kind === "secret" || value === field.defaultValue;

  return (
    <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-center md:gap-6">
      <div className="grid gap-1">
        <Label htmlFor={inputId} className="flex items-center gap-2 font-medium">
          {field.label}
          {changed && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
              belum disimpan
            </span>
          )}
        </Label>
        <p className="text-xs text-muted-foreground">{field.description}</p>
        {!isDefault && !disabled && (
          <button
            type="button"
            onClick={() => onChange(field.defaultValue)}
            className="justify-self-start text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Kembalikan ke bawaan{field.defaultValue === "" ? "" : ` (${String(defaultLabel(field))})`}
          </button>
        )}
      </div>

      <div className={cn(field.kind === "bool" && "md:justify-self-end")}>
        {field.kind === "bool" ? (
          <Switch
            id={inputId}
            checked={value === true}
            onCheckedChange={(checked) => onChange(checked)}
            disabled={disabled}
          />
        ) : field.kind === "select" ? (
          <select
            id={inputId}
            className={SELECT_CLASS}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          >
            {field.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : field.kind === "media" ? (
          <MediaPicker id={inputId} value={String(value)} disabled={disabled} onChange={onChange} />
        ) : field.kind === "color" ? (
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label={field.label}
              className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-transparent p-1 disabled:cursor-not-allowed"
              value={String(value) || "#c96442"}
              onChange={(e) => onChange(e.target.value)}
              disabled={disabled}
            />
            <Input
              id={inputId}
              placeholder="Warna tema bawaan"
              maxLength={7}
              value={String(value)}
              onChange={(e) => onChange(e.target.value.trim())}
              disabled={disabled}
            />
          </div>
        ) : field.kind === "secret" ? (
          <Input
            id={inputId}
            type="password"
            autoComplete="new-password"
            maxLength={field.maxLength ?? undefined}
            placeholder={field.isSet ? "•••••••• (tersimpan — isi untuk mengganti)" : "Belum diisi"}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        ) : field.kind === "number" ? (
          <Input
            id={inputId}
            type="number"
            min={field.min ?? undefined}
            max={field.max ?? undefined}
            value={String(value)}
            onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
            disabled={disabled}
          />
        ) : (
          <Input
            id={inputId}
            maxLength={field.maxLength ?? undefined}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
          />
        )}
      </div>
    </div>
  );
}

/** The default as the admin would read it (an option's label, not its value). */
function defaultLabel(field: SettingField): Value {
  return field.options.find((o) => o.value === field.defaultValue)?.label ?? field.defaultValue;
}
