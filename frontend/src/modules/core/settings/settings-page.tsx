import { useEffect, useId, useMemo } from "react";
import { useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, HardDrive, Info, RotateCcw, Save, Send } from "lucide-react";
import { toast } from "sonner";

import { submitHandler, useAppForm } from "@/components/form";
import { PageContainer } from "@/components/layout/page-container";
import { useThemeConfig } from "@/components/themes/active-theme";
import { DEFAULT_STYLE, DEFAULT_THEME } from "@/components/themes/theme.config";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/ui/combobox";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { settingsPermission } from "@/lib/rbac";
import { cn, rangeKeys } from "@/lib/utils";

import type { SettingField } from "@/bindings/SettingField";
import { BrandPreview } from "./brand-preview";
import { EmailPreview } from "./email-preview";
import { MediaPicker } from "./media-picker";
import { SecuritySummary } from "./security-summary";
import { StoragePreview } from "./storage-preview";
import { StorageUsage } from "./storage-usage";
import { ThemeGallery } from "./theme-gallery";
import type { Look } from "./theme-gallery";

type Value = string | number | boolean;

/** One settings group (`section` = group key, e.g. "general"); its fields are saved together. */
export function SettingsPage({ section }: { section: string }) {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canUpdate = can(settingsPermission(section, "update"));
  const page = $api.useQuery("get", "/api/internal/settings");
  const save = $api.useMutation("put", "/api/internal/settings");
  const testEmail = $api.useMutation("post", "/api/internal/settings/email/test");
  const testStorage = $api.useMutation("post", "/api/internal/settings/storage/test");
  const testNotifications = $api.useMutation("post", "/api/internal/settings/notifications/test");

  const group = page.data?.groups.find((g) => g.key === section);

  // The server's values for this group, flattened to `key(field.id) → value`.
  const saved = useMemo(() => {
    const map: Record<string, Value> = {};
    for (const field of group?.fields ?? []) map[key(field.id)] = field.value;
    return map;
  }, [group]);
  const isChanged = (values: Record<string, Value>, id: string) =>
    values[key(id)] !== undefined && values[key(id)] !== saved[key(id)];

  const form = useAppForm({
    defaultValues: saved,
    onSubmit: async ({ value, formApi }) => {
      const values = Object.fromEntries(
        (group?.fields ?? []).filter((f) => isChanged(value, f.id)).map((f) => [f.id, value[key(f.id)]]),
      );
      if (Object.keys(values).length === 0) return;
      try {
        await save.mutateAsync({ body: { values } });
      } catch (e) {
        toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal menyimpan pengaturan.");
        return;
      }
      // A secret is never sent back, so the refetch may not change `saved` and the effect below
      // would not fire: clear typed secrets now, or they would stay "Belum disimpan".
      const secrets = (group?.fields ?? []).filter((f) => f.kind === "secret").map((f) => key(f.id));
      formApi.reset({ ...value, ...Object.fromEntries(secrets.map((k) => [k, saved[k]])) });
      // Prefix match: also covers the page's own query, whatever its init key looks like.
      // The refetch changes `saved`, which the effect below makes the form's new baseline.
      void queryClient.invalidateQueries({
        queryKey: ["get", "/api/internal/settings"],
      });
      // The app name, time zone and date format are read everywhere through this one.
      void queryClient.invalidateQueries({
        queryKey: ["get", "/api/internal/settings/public"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["get", "/api/internal/me/profile"],
      });
      toast.success("Pengaturan disimpan.");
    },
  });
  // New server data (first load, after a save) becomes the form's values and its baseline.
  useEffect(() => form.reset(saved), [form, saved]);
  const formId = useId();
  const draft = useStore(form.store, (s) => s.values);

  // A picked theme or style previews across the whole app at once; leaving without saving puts the saved one back.
  const { setActiveTheme, setActiveStyle } = useThemeConfig();
  usePreview(draft[key("display.theme")], saved[key("display.theme")], setActiveTheme);
  usePreview(draft[key("display.style")], saved[key("display.style")], setActiveStyle);
  const look: Look = {
    theme: String(draft[key("display.theme")] ?? DEFAULT_THEME),
    style: String(draft[key("display.style")] ?? DEFAULT_STYLE),
  };

  const changed = (group?.fields ?? []).filter((f) => isChanged(draft, f.id));

  const testAction =
    group?.key === "email" && canUpdate ? (
      <Button
        type="button"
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
    ) : group?.key === "storage" && canUpdate ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={changed.length > 0 || testStorage.isPending}
        title={changed.length > 0 ? "Simpan perubahan terlebih dahulu" : undefined}
        onClick={() =>
          testStorage.mutate(
            {},
            {
              onSuccess: (data) =>
                toast.success(
                  data.driver === "s3"
                    ? "Bucket S3 bisa ditulis dan dibaca."
                    : "Folder penyimpanan server bisa ditulis.",
                ),
              onError: (e: unknown) =>
                toast.error(e instanceof ApiClientError ? e.userMessage : "Uji penyimpanan gagal."),
            },
          )
        }
      >
        <HardDrive className="mr-2 size-4" />
        {testStorage.isPending ? "Menguji…" : "Uji koneksi"}
      </Button>
    ) : group?.key === "notifications" && canUpdate ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={changed.length > 0 || testNotifications.isPending}
        title={changed.length > 0 ? "Simpan perubahan terlebih dahulu" : "Kirim notifikasi uji ke akun Anda"}
        onClick={() =>
          testNotifications.mutate(
            {},
            {
              onSuccess: (results) => {
                void queryClient.invalidateQueries({
                  queryKey: ["get", "/api/internal/notifications"],
                });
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
    ) : undefined;

  // What the drafted values mean, redrawn as the admin edits: Umum previews the brand,
  // Keamanan reads the policy back in plain words, Email shows the message in an inbox.
  const aside =
    group?.key === "general" ? (
      <BrandPreview
        name={String(draft[key("general.app_name")] ?? "")}
        logoId={String(draft[key("general.logo")] ?? "")}
        faviconId={String(draft[key("general.favicon")] ?? "")}
      />
    ) : group?.key === "security" ? (
      <SecuritySummary
        sessionDays={draft[key("security.session_days")]}
        impersonationMinutes={draft[key("security.impersonation_minutes")]}
        maxAttempts={draft[key("security.max_login_attempts")]}
        lockoutMinutes={draft[key("security.lockout_minutes")]}
        require2fa={draft[key("security.require_2fa")]}
      />
    ) : group?.key === "email" ? (
      <EmailPreview
        host={String(draft[key("email.smtp_host")] ?? "")}
        port={draft[key("email.smtp_port")]}
        security={String(draft[key("email.smtp_security")] ?? "")}
        fromAddress={String(draft[key("email.from_address")] ?? "")}
        fromName={String(draft[key("email.from_name")] ?? "")}
        action={
          testAction && (
            <>
              {testAction}
              <p className="text-xs text-muted-foreground">
                {changed.length > 0
                  ? "Simpan dulu: email uji memakai nilai yang sudah disimpan."
                  : "Dikirim ke email akun Anda, memakai nilai yang sudah disimpan."}
              </p>
            </>
          )
        }
      />
    ) : group?.key === "storage" ? (
      <StoragePreview
        driver={String(draft[key("storage.driver")] ?? "")}
        maxUploadMb={draft[key("storage.max_upload_mb")]}
        endpoint={String(draft[key("storage.s3_endpoint")] ?? "")}
        region={String(draft[key("storage.s3_region")] ?? "")}
        bucket={String(draft[key("storage.s3_bucket")] ?? "")}
        accessKey={String(draft[key("storage.s3_access_key")] ?? "")}
        hasSecret={
          Boolean(draft[key("storage.s3_secret_key")]) ||
          Boolean(group.fields.find((f) => f.id === "storage.s3_secret_key")?.isSet)
        }
        action={
          testAction && (
            <>
              {testAction}
              <p className="text-xs text-muted-foreground">
                {changed.length > 0
                  ? "Simpan dulu: uji koneksi memakai nilai yang sudah disimpan."
                  : "Mencoba menulis file uji ke lokasi yang sudah disimpan."}
              </p>
            </>
          )
        }
      >
        <StorageUsage canMove={canUpdate && changed.length === 0} />
      </StoragePreview>
    ) : null;

  return (
    <PageContainer
      pageTitle={group?.label ?? "Pengaturan"}
      pageDescription={
        canUpdate ? "Berlaku untuk seluruh aplikasi dan semua pengguna." : "Anda hanya dapat melihat pengaturan ini."
      }
      pageHeaderAction={
        canUpdate && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => form.reset()}
              disabled={changed.length === 0 || save.isPending}
            >
              <RotateCcw className="mr-2 size-4" /> Batalkan
            </Button>
            {/* In the page header, outside the `<form>`: `form={formId}` makes it that form's submit. */}
            <form.AppForm>
              <form.SubmitButton form={formId} disabled={changed.length === 0 || save.isPending}>
                <Save className="mr-2 size-4" />
                {save.isPending ? "Menyimpan…" : changed.length > 0 ? `Simpan (${changed.length})` : "Simpan"}
              </form.SubmitButton>
            </form.AppForm>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {page.isLoading && rangeKeys(2, "sk").map((k) => <Skeleton key={k} className="h-48 w-full" />)}

        {page.data && !group && <p className="text-sm text-muted-foreground">Bagian pengaturan tidak ditemukan.</p>}

        {group && (
          <form
            id={formId}
            noValidate
            onSubmit={submitHandler(form)}
            className={cn(
              "flex flex-col gap-3",
              // A page with an aside shows it beside the fields (below them under xl).
              aside && "gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start",
            )}
          >
            <div className="grid gap-4">
              {sectionsOf(group.key, group.fields, draft).map((section) => (
                <section
                  key={section.title ?? "fields"}
                  className="divide-y rounded-lg border bg-card shadow-(--shadow-card)"
                >
                  {section.title && (
                    <header className="grid gap-0.5 bg-muted/30 px-4 py-3">
                      <h2 className="text-sm font-semibold">{section.title}</h2>
                      <p className="text-xs text-muted-foreground">{section.description}</p>
                    </header>
                  )}
                  {section.fields.map((field) => (
                    <form.Field key={field.id} name={key(field.id)}>
                      {(f) => (
                        <FieldRow
                          field={field}
                          value={f.state.value ?? field.value}
                          changed={isChanged(draft, field.id)}
                          disabled={!canUpdate || save.isPending}
                          onChange={(v) => f.handleChange(v)}
                          look={look}
                          note={
                            field.kind !== "theme"
                              ? undefined
                              : field.id === "display.theme" && draft[key("display.primary_color")]
                                ? `Warna utama kustom ${String(draft[key("display.primary_color")])} sedang menimpa warna utama tema. Kosongkan "Warna utama" di bawah untuk memakai warna preset.`
                                : draft[key(field.id)] !== saved[key(field.id)]
                                  ? "Ini baru pratinjau di layar Anda. Klik Simpan untuk menerapkannya ke semua pengguna."
                                  : undefined
                          }
                        />
                      )}
                    </form.Field>
                  ))}
                </section>
              ))}
            </div>
            {aside}
            {testAction && !["email", "storage"].includes(group.key) && (
              <div className="flex flex-wrap items-center gap-3">
                {testAction}
                <span className="text-sm text-muted-foreground">Memakai nilai yang sudah disimpan.</span>
              </div>
            )}
          </form>
        )}
      </div>
    </PageContainer>
  );
}

/** Pages whose fields read better in titled groups; ids are the setting key after the group. */
const SECTIONS: Record<
  string,
  { title: string; description: string; keys: string[]; showIf?: { key: string; value: Value } }[]
> = {
  email: [
    {
      title: "Server SMTP",
      description: "Server yang mengirim email atas nama aplikasi. Ambil nilainya dari penyedia email Anda.",
      keys: ["smtp_host", "smtp_port", "smtp_security", "smtp_username", "smtp_password"],
    },
    { title: "Pengirim", description: "Nama dan alamat yang dilihat penerima.", keys: ["from_address", "from_name"] },
  ],
  storage: [
    {
      title: "Lokasi dan batas",
      description: "Tempat file baru dari Media disimpan, dan seberapa besar satu file boleh diunggah.",
      keys: ["driver", "max_upload_mb"],
    },
    {
      title: "Bucket S3",
      description: "Dari penyedia S3 Anda (AWS, Cloudflare R2, MinIO, Wasabi).",
      keys: ["s3_endpoint", "s3_region", "s3_bucket", "s3_access_key", "s3_secret_key"],
      showIf: { key: "driver", value: "s3" },
    },
  ],
};

/**
 * The group's fields split into its `SECTIONS` (anything unlisted last, untitled), else one
 * block. A section with `showIf` shows only while that drafted setting has that value.
 */
function sectionsOf(group: string, fields: SettingField[], draft: Record<string, Value>) {
  const defs = SECTIONS[group] ?? [];
  const keyOf = (f: SettingField) => f.id.slice(group.length + 1);
  const listed = new Set(defs.flatMap((d) => d.keys));
  const rest = fields.filter((f) => !listed.has(keyOf(f)));
  return [
    ...defs
      .filter((d) => !d.showIf || draft[key(`${group}.${d.showIf.key}`)] === d.showIf.value)
      .map((d) => ({ ...d, fields: fields.filter((f) => d.keys.includes(keyOf(f))) })),
    ...(rest.length ? [{ title: undefined, description: undefined, fields: rest }] : []),
  ];
}

/**
 * A setting id as a form field name. Ids look like `display.theme` and TanStack Form reads a
 * dot in a name as nesting, so the form keeps a flat record keyed `display/theme`.
 */
function key(id: string) {
  return id.replaceAll(".", "/");
}

/** Shows `draft` app-wide while it differs from `saved`; puts `saved` back on leave. */
function usePreview(draft: Value | undefined, saved: Value | undefined, apply: (value: string) => void) {
  useEffect(() => {
    if (typeof draft !== "string") return;
    apply(draft);
    return () => {
      if (typeof saved === "string") apply(saved);
    };
  }, [draft, saved, apply]);
}

function FieldRow({
  field,
  value,
  changed,
  disabled,
  onChange,
  note,
  look,
}: {
  field: SettingField;
  value: Value;
  changed: boolean;
  disabled: boolean;
  onChange: (value: Value) => void;
  /** A remark under the description, e.g. what overrides this setting. */
  note?: string;
  /** The theme and style as drafted, so each gallery previews its options with the other. */
  look: Look;
}) {
  const inputId = `setting-${field.id}`;
  // A secret's value is never sent back, so it has no visible default to return to.
  const isDefault = field.kind === "secret" || value === field.defaultValue;

  return (
    <div
      className={cn(
        "grid gap-3 p-4",
        // A gallery needs the full width; every other control sits beside its label.
        field.kind !== "theme" && "md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-center md:gap-6",
      )}
    >
      <div className="grid gap-1">
        <Label htmlFor={inputId} className="flex items-center gap-2 font-medium">
          {field.label}
          {changed && (
            <Badge variant="warning">Belum disimpan</Badge>
          )}
        </Label>
        <p className="text-xs text-muted-foreground">{field.description}</p>
        {note && (
          <Alert variant="info" className="mt-1">
            <Info />
            <AlertDescription className="text-current">{note}</AlertDescription>
          </Alert>
        )}
        {!isDefault && !disabled && (
          <Button
            type="button"
            variant="link"
            size="xs"
            onClick={() => onChange(field.defaultValue)}
            className="h-auto justify-self-start p-0 text-muted-foreground"
          >
            Kembalikan ke bawaan
            {field.defaultValue === "" ? "" : ` (${String(defaultLabel(field))})`}
          </Button>
        )}
      </div>

      <div className={cn(field.kind === "bool" && "md:justify-self-end")}>
        {field.kind === "theme" ? (
          <ThemeGallery
            axis={field.id === "display.style" ? "style" : "theme"}
            look={look}
            options={field.options}
            value={String(value)}
            disabled={disabled}
            onChange={(v) => onChange(v)}
          />
        ) : field.kind === "bool" ? (
          <Switch
            id={inputId}
            checked={value === true}
            onCheckedChange={(checked) => onChange(checked)}
            disabled={disabled}
          />
        ) : field.kind === "select" ? (
          <OptionSelect
            id={inputId}
            options={field.options}
            value={String(value)}
            onValueChange={onChange}
            disabled={disabled}
            className="w-full"
          />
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
