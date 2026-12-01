import { useMemo, useState } from "react";

import type { ColumnDef } from "@/components/data-table/column-def";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { DateRangeFilter, lastDays, rangeToQuery } from "@/components/data-table/date-range-filter";
import type { DateRange } from "@/components/data-table/date-range-filter";
import { INFINITE_PAGE_SIZE } from "@/components/data-table/infinite-pages";
import { ServerDataTable } from "@/components/data-table/server-data-table";
import { PageContainer } from "@/components/layout/page-container";
import { Badge } from "@/components/ui/badge";
import { OptionSelect } from "@/components/ui/combobox";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { $api } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";

import type { DeliveryResponse } from "@/bindings/DeliveryResponse";
import { ChannelIcon, CHANNELS } from "./notify-shared";

const STATUS: Record<string, { label: string; variant: "success" | "danger" | "muted" }> = {
  sent: { label: "Terkirim", variant: "success" },
  failed: { label: "Gagal", variant: "danger" },
  queued: { label: "Antre", variant: "muted" },
};

function Status({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, variant: "muted" as const };
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

/** Notifikasi › Riwayat: every message sent outside the app, newest first. */
export function DeliveriesPage() {
  const [range, setRange] = useState<DateRange>(() => lastDays(7));
  const [status, setStatus] = useState("all");
  const [channel, setChannel] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<DeliveryResponse | null>(null);
  const list = $api.useQuery("get", "/api/internal/notify/deliveries", {
    params: {
      query: {
        page,
        pageSize: INFINITE_PAGE_SIZE,
        status: status === "all" ? undefined : status,
        channel: channel === "all" ? undefined : channel,
        ...rangeToQuery(range),
      },
    },
  });
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };

  const columns = useMemo<ColumnDef<DeliveryResponse>[]>(
    () => [
      {
        id: "waktu",
        header: "Waktu",
        cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{formatDateTime(row.original.createdAt)}</span>,
      },
      {
        id: "pesan",
        header: "Pesan",
        cell: ({ row: { original: d } }) => (
          <div className="grid min-w-0">
            <span className="truncate font-medium">{d.title}</span>
            <code className="truncate text-xs text-muted-foreground">{d.eventKey}</code>
          </div>
        ),
      },
      {
        id: "penerima",
        header: "Penerima",
        cell: ({ row: { original: d } }) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <ChannelIcon channel={d.channel} className="size-7" />
            <div className="grid min-w-0">
              <span className="truncate">{d.recipient}</span>
              <span className="truncate text-xs text-muted-foreground">{d.target}</span>
            </div>
          </div>
        ),
      },
      { id: "status", header: "Status", cell: ({ row }) => <Status status={row.original.status} /> },
    ],
    [],
  );

  return (
    <PageContainer
      pageTitle="Riwayat"
      pageDescription="Setiap notifikasi yang dikirim lewat Telegram, WhatsApp, atau email, beserta hasilnya."
    >
      <ServerDataTable
        columns={columns}
        data={list.data?.items ?? []}
        total={list.data?.total_items ?? 0}
        page={page}
        limit={INFINITE_PAGE_SIZE}
        isLoading={list.isLoading || list.isFetching}
        onRefresh={() => void list.refetch()}
        isRefreshing={list.isFetching}
        onPageChange={setPage}
        getRowId={(d) => d.id}
        onRowClick={setOpen}
        emptyMessage="Tidak ada pengiriman pada rentang dan filter ini."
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
            filterChildren={
              <>
                <OptionSelect
                  size="sm"
                  aria-label="Filter status"
                  className="w-40"
                  options={[
                    { value: "all", label: "Semua status" },
                    ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })),
                  ]}
                  value={status}
                  onValueChange={filter(setStatus)}
                />
                <OptionSelect
                  size="sm"
                  aria-label="Filter saluran"
                  className="w-40"
                  options={[
                    { value: "all", label: "Semua saluran" },
                    ...Object.entries(CHANNELS).map(([value, c]) => ({ value, label: c.label })),
                  ]}
                  value={channel}
                  onValueChange={filter(setChannel)}
                />
              </>
            }
          />
        )}
      </ServerDataTable>

      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full gap-0 sm:max-w-lg">
          {open && <DeliveryDetails delivery={open} />}
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}

function DeliveryDetails({ delivery: d }: { delivery: DeliveryResponse }) {
  const facts: [string, React.ReactNode][] = [
    ["Status", <Status key="s" status={d.status} />],
    ["Penerima", d.recipient],
    [
      "Tujuan",
      <span key="t" className="break-all font-mono text-xs">
        {d.target}
        {d.threadId && `, topik ${d.threadId}`}
      </span>,
    ],
    ["Saluran", CHANNELS[d.channel]?.label ?? d.channel],
    ["Kejadian", <code key="k" className="text-xs">{d.eventKey}</code>],
    ["Dibuat", formatDateTime(d.createdAt)],
    ["Terkirim", d.sentAt ? formatDateTime(d.sentAt) : "—"],
  ];
  return (
    <>
      <SheetHeader className="flex-row items-center gap-3 border-b">
        <ChannelIcon channel={d.channel} className="size-10" />
        <div className="grid min-w-0 gap-0.5">
          <SheetTitle className="truncate">{d.title}</SheetTitle>
          <SheetDescription>{d.recipient}</SheetDescription>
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
        {d.error && (
          <section className="grid gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-4">
            <h3 className="text-sm font-medium text-destructive">Alasan gagal</h3>
            <p className="whitespace-pre-wrap break-all text-sm">{d.error}</p>
          </section>
        )}
        {d.body && (
          <section className="grid gap-2 rounded-md border bg-muted/30 p-4">
            <h3 className="text-sm font-medium">Isi pesan</h3>
            <p className="whitespace-pre-wrap text-sm">{d.body}</p>
          </section>
        )}
      </div>
    </>
  );
}
