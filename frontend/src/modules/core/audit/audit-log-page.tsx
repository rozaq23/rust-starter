import { useMemo, useState } from "react";

import type { ColumnDef, ColumnFiltersState, OnChangeFn } from "@/components/data-table/column-def";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { DateRangeFilter, lastDays, rangeToQuery } from "@/components/data-table/date-range-filter";
import type { DateRange } from "@/components/data-table/date-range-filter";
import { INFINITE_PAGE_SIZE } from "@/components/data-table/infinite-pages";
import { ServerDataTable } from "@/components/data-table/server-data-table";
import { PageContainer } from "@/components/layout/page-container";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { $api } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";

import type { AuditLogResponse } from "@/bindings/AuditLogResponse";

const AREAS = [
  { value: "auth", label: "Semua: Masuk & keamanan akun" },
  { value: "user", label: "Semua: Pengguna" },
  { value: "role", label: "Semua: Peran" },
  { value: "setting", label: "Semua: Pengaturan" },
];

/** Who did what, when, from where. Read-only, newest first, the last 7 days to start with. */
export function AuditLogPage() {
  const [range, setRange] = useState<DateRange>(() => lastDays(7));
  const [action, setAction] = useState("all");
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<AuditLogResponse | null>(null);

  const search = (columnFilters.find((f) => f.id === "pelaku")?.value as string | undefined)?.trim() ?? "";
  const actions = $api.useQuery("get", "/api/audit-logs/actions");
  const logs = $api.useQuery("get", "/api/audit-logs", {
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

  const columns = useMemo<ColumnDef<AuditLogResponse>[]>(
    () => [
      {
        id: "waktu",
        header: "Waktu",
        cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{formatDateTime(row.original.at)}</span>,
      },
      { id: "pelaku", header: "Pelaku", cell: ({ row }) => row.original.actorEmail ?? "—" },
      {
        id: "aksi",
        header: "Aksi",
        cell: ({ row }) => (
          <>
            <span className="font-medium">{row.original.actionLabel}</span>
            <code className="ml-2 text-xs text-muted-foreground">{row.original.action}</code>
          </>
        ),
      },
      { id: "sasaran", header: "Sasaran", cell: ({ row }) => row.original.target ?? "—" },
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
              <Select
                value={action}
                onValueChange={(v) => {
                  setAction(v);
                  setPage(1);
                }}
              >
                <SelectTrigger size="sm" aria-label="Filter aksi" className="w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua aksi</SelectItem>
                  {AREAS.map((a) => (
                    <SelectItem key={a.value} value={a.value}>
                      {a.label}
                    </SelectItem>
                  ))}
                  {(actions.data ?? []).map((a) => (
                    <SelectItem key={a.key} value={a.key}>
                      {a.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        )}
      </ServerDataTable>

      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-lg">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{open.actionLabel}</SheetTitle>
                <SheetDescription>{formatDateTime(open.at)}</SheetDescription>
              </SheetHeader>
              <LogDetails log={open} />
            </>
          )}
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}

function LogDetails({ log }: { log: AuditLogResponse }) {
  const rows: [string, React.ReactNode][] = [
    ["Pelaku", log.actorEmail ?? "—"],
    ["Aksi", <code key="a" className="text-xs">{log.action}</code>],
    ["Sasaran", log.target ?? "—"],
    ["IP", <span key="ip" className="font-mono">{log.ipAddress ?? "—"}</span>],
    ["Perangkat", <span key="ua" className="break-all">{log.userAgent ?? "—"}</span>],
  ];
  return (
    <dl className="grid gap-x-4 gap-y-2 px-4 text-sm sm:grid-cols-[7rem_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <dt className="text-muted-foreground">Rincian</dt>
      <dd>
        {log.details ? (
          <pre className="whitespace-pre-wrap break-all rounded-md bg-muted p-2 font-mono text-xs">
            {JSON.stringify(log.details, null, 2)}
          </pre>
        ) : (
          "—"
        )}
      </dd>
    </dl>
  );
}
