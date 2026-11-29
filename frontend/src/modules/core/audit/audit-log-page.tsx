import { useMemo, useState } from "react";
import {
  Fingerprint,
  Image,
  KeyRound,
  ListFilter,
  Megaphone,
  MonitorSmartphone,
  Settings,
  Shield,
  UserRound,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { ColumnDef, ColumnFiltersState, OnChangeFn } from "@/components/data-table/column-def";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { DateRangeFilter, lastDays, rangeToQuery } from "@/components/data-table/date-range-filter";
import type { DateRange } from "@/components/data-table/date-range-filter";
import { INFINITE_PAGE_SIZE } from "@/components/data-table/infinite-pages";
import { ServerDataTable } from "@/components/data-table/server-data-table";
import { PageContainer } from "@/components/layout/page-container";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OptionSelect } from "@/components/ui/combobox";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { $api } from "@/lib/api";
import { formatDateTime, longDateAt } from "@/lib/clock";
import { cn } from "@/lib/utils";

import type { AuditLogResponse } from "@/bindings/AuditLogResponse";

// The first part of an action key (`auth.login` → `auth`); the API filters by it as a prefix.
const AREAS: Record<string, { label: string; icon: LucideIcon }> = {
  auth: { label: "Masuk & keamanan akun", icon: Fingerprint },
  user: { label: "Pengguna", icon: Users },
  role: { label: "Peran", icon: Shield },
  setting: { label: "Pengaturan", icon: Settings },
  media: { label: "Media", icon: Image },
  announcement: { label: "Pengumuman", icon: Megaphone },
  apikey: { label: "API key", icon: KeyRound },
};

// Worth a second look even when nothing was removed.
const WATCH = new Set([
  "auth.login_failed",
  "auth.mfa_disabled",
  "auth.impersonation_started",
  "auth.sessions_revoked",
  "user.deactivated",
  "user.roles_changed",
  "role.updated",
]);

const TONE = {
  neutral: "bg-muted text-muted-foreground",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/10 text-destructive",
};

function toneOf(action: string): keyof typeof TONE {
  if (/\.(deleted|purged)$/.test(action)) return "destructive";
  return WATCH.has(action) ? "warning" : "neutral";
}

/** The area's icon in a tile coloured by how much the action deserves attention. */
function ActionIcon({ action, className }: { action: string; className?: string }) {
  const Icon = AREAS[action.split(".")[0]]?.icon ?? ListFilter;
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md", TONE[toneOf(action)], className)}>
      <Icon className="size-4" />
    </span>
  );
}

/** "13:43" plus "Hari ini", "Kemarin" or the date, in the app's time zone. */
function when(at: string) {
  const date = formatDateTime(at, false);
  const time = formatDateTime(at).slice(date.length + 1);
  const day =
    date === formatDateTime(new Date(), false)
      ? "Hari ini"
      : date === formatDateTime(new Date(Date.now() - 86_400_000), false)
        ? "Kemarin"
        : date;
  return { time, day };
}

function Actor({ email }: { email: string | null }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar className="size-7">
        <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
          {email ? email.charAt(0).toUpperCase() : <MonitorSmartphone className="size-3.5" />}
        </AvatarFallback>
      </Avatar>
      <span className={cn("truncate", !email && "text-muted-foreground")}>{email ?? "Sistem"}</span>
    </div>
  );
}

/** Who did what, when, from where. Read-only, newest first, the last 7 days to start with. */
export function AuditLogPage() {
  const [range, setRange] = useState<DateRange>(() => lastDays(7));
  const [action, setAction] = useState("all");
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<AuditLogResponse | null>(null);

  const search = (columnFilters.find((f) => f.id === "pelaku")?.value as string | undefined)?.trim() ?? "";
  const actions = $api.useQuery("get", "/api/internal/audit-logs/actions");
  const logs = $api.useQuery("get", "/api/internal/audit-logs", {
    params: {
      query: {
        page,
        pageSize: INFINITE_PAGE_SIZE,
        search: search || undefined,
        action: action === "all" ? undefined : action,
        ...rangeToQuery(range),
      },
    },
  });

  // Any filter change starts the list over from the newest row.
  const onColumnFiltersChange: OnChangeFn<ColumnFiltersState> = (updater) => {
    setColumnFilters((prev) => (typeof updater === "function" ? updater(prev) : updater));
    setPage(1);
  };
  const filterAction = (value: string) => {
    setAction(value);
    setPage(1);
  };

  const columns = useMemo<ColumnDef<AuditLogResponse>[]>(
    () => [
      {
        id: "waktu",
        header: "Waktu",
        cell: ({ row }) => {
          const { time, day } = when(row.original.at);
          return (
            <div className="grid whitespace-nowrap">
              <span className="font-medium tabular-nums">{time}</span>
              <span className="text-xs text-muted-foreground">{day}</span>
            </div>
          );
        },
      },
      {
        id: "aksi",
        header: "Aksi",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <ActionIcon action={row.original.action} />
            <div className="grid min-w-0">
              <span className="truncate font-medium">{row.original.actionLabel}</span>
              <code className="truncate text-xs text-muted-foreground">{row.original.action}</code>
            </div>
          </div>
        ),
      },
      { id: "pelaku", header: "Pelaku", cell: ({ row }) => <Actor email={row.original.actorEmail} /> },
      {
        id: "sasaran",
        header: "Sasaran",
        cell: ({ row }) => (
          <span className={cn("block max-w-72 truncate", !row.original.target && "text-muted-foreground")}>
            {row.original.target ?? "—"}
          </span>
        ),
      },
      {
        id: "ip",
        header: "IP",
        cell: ({ row }) => <span className="font-mono text-xs text-muted-foreground">{row.original.ipAddress ?? "—"}</span>,
      },
    ],
    [],
  );

  return (
    <PageContainer pageTitle="Audit log" pageDescription="Jejak aktivitas penting: siapa, melakukan apa, kapan, dan dari mana.">
      <ServerDataTable
        columns={columns}
        data={logs.data?.items ?? []}
        total={logs.data?.total_items ?? 0}
        page={page}
        limit={INFINITE_PAGE_SIZE}
        isLoading={logs.isLoading || logs.isFetching}
        onRefresh={() => void logs.refetch()}
        isRefreshing={logs.isFetching}
        onPageChange={setPage}
        getRowId={(log) => log.id}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
        onRowClick={setOpen}
        emptyMessage="Tidak ada catatan pada rentang dan filter ini."
      >
        {(table) => (
          <DataTableToolbar
            table={table}
            leading={
              <DateRangeFilter
                value={range}
                onChange={(r) => {
                  setRange(r);
                  setPage(1);
                }}
              />
            }
            searchKey="pelaku"
            searchPlaceholder="Cari email pelaku atau sasaran…"
            filterChildren={
              <OptionSelect
                size="sm"
                aria-label="Filter aksi"
                className="w-64"
                searchPlaceholder="Cari aksi…"
                options={[
                  { value: "all", label: "Semua aksi" },
                  ...Object.entries(AREAS).map(([value, a]) => ({ value, label: `Semua: ${a.label}`, group: "Per area" })),
                  ...(actions.data ?? []).map((a) => ({ value: a.key, label: a.label, group: "Aksi" })),
                ]}
                value={action}
                onValueChange={filterAction}
              />
            }
          />
        )}
      </ServerDataTable>

      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full gap-0 sm:max-w-lg">
          {open && (
            <LogDetails
              log={open}
              onActor={(email) => {
                onColumnFiltersChange([{ id: "pelaku", value: email }]);
                setOpen(null);
              }}
              onAction={(key) => {
                filterAction(key);
                setOpen(null);
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}

// Names for the keys the server puts in `details`; others show as they are.
const DETAIL_LABELS: Record<string, string> = {
  changed: "Yang diubah",
  roles: "Peran",
  permissions: "Izin",
  scopes: "Akses",
  apiKey: "Lewat API key",
  to: "Ke",
  files: "Jumlah file",
  step: "Tahap",
  scope: "Cakupan",
};

function DetailValue({ value }: { value: unknown }) {
  if (Array.isArray(value)) {
    return value.length ? (
      <div className="flex flex-wrap gap-1">
        {value.map((v) => (
          <Badge key={String(v)} variant="outline" className="font-mono font-normal">
            {String(v)}
          </Badge>
        ))}
      </div>
    ) : (
      <span className="text-muted-foreground">kosong</span>
    );
  }
  if (value !== null && typeof value === "object") {
    return <pre className="whitespace-pre-wrap break-all font-mono text-xs">{JSON.stringify(value, null, 2)}</pre>;
  }
  return <span className="break-all">{String(value)}</span>;
}

/** "Chrome di Windows" from a user agent; good enough to tell one device from another. */
function deviceOf(ua: string): string | null {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  const os = /Windows/.test(ua)
    ? "Windows"
    : /iPhone|iPad/.test(ua)
      ? "iOS"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  return browser && os ? `${browser} di ${os}` : browser ?? os;
}

function LogDetails({
  log,
  onActor,
  onAction,
}: {
  log: AuditLogResponse;
  onActor: (email: string) => void;
  onAction: (key: string) => void;
}) {
  const details = Object.entries(log.details ?? {});
  const device = log.userAgent ? deviceOf(log.userAgent) : null;
  const { time } = when(log.at);
  const facts: [string, React.ReactNode][] = [
    ["Pelaku", <Actor key="a" email={log.actorEmail} />],
    ["Sasaran", log.target ?? <span className="text-muted-foreground">—</span>],
    ["Alamat IP", <span key="ip" className="font-mono text-xs">{log.ipAddress ?? "—"}</span>],
    [
      "Perangkat",
      log.userAgent ? (
        <div key="ua" className="grid gap-0.5">
          {device && <span>{device}</span>}
          <span className="break-all text-xs text-muted-foreground">{log.userAgent}</span>
        </div>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
    ],
  ];

  return (
    <>
      <SheetHeader className="flex-row items-center gap-3 border-b">
        <ActionIcon action={log.action} className="size-10" />
        <div className="grid min-w-0 gap-0.5">
          <SheetTitle className="truncate">{log.actionLabel}</SheetTitle>
          <SheetDescription>
            {longDateAt(new Date(log.at))}, pukul {time}
          </SheetDescription>
        </div>
      </SheetHeader>

      <div className="grid flex-1 content-start gap-6 overflow-y-auto p-4">
        <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[6rem_1fr]">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0">{value}</dd>
            </div>
          ))}
        </dl>

        {details.length > 0 && (
          <section className="grid gap-3 rounded-md border bg-muted/30 p-4">
            <h3 className="text-sm font-medium">Rincian</h3>
            <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[6rem_1fr]">
              {details.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{DETAIL_LABELS[k] ?? k}</dt>
                  <dd className="min-w-0">
                    <DetailValue value={v} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <p className="text-xs text-muted-foreground">
          Kode aksi <code>{log.action}</code>. Catatan audit tidak bisa diubah atau dihapus dari aplikasi.
        </p>
      </div>

      <SheetFooter className="flex-row flex-wrap border-t">
        {log.actorEmail && (
          <Button type="button" variant="outline" size="sm" onClick={() => onActor(log.actorEmail!)}>
            <UserRound className="size-4" />
            Aktivitas email ini
          </Button>
        )}
        <Button type="button" variant="outline" size="sm" onClick={() => onAction(log.action)}>
          <ListFilter className="size-4" />
          Aksi serupa
        </Button>
      </SheetFooter>
    </>
  );
}
