import { Fragment, useDeferredValue, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, History } from "lucide-react";

import { PageContainer } from "@/components/layout/page-container";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { $api } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { rangeKeys } from "@/lib/utils";

import type { AuditLogResponse } from "@/bindings/AuditLogResponse";

const PAGE_SIZE = 25;
const AREAS = [
  { value: "auth", label: "Semua: Masuk & keamanan akun" },
  { value: "user", label: "Semua: Pengguna" },
  { value: "role", label: "Semua: Peran" },
  { value: "setting", label: "Semua: Pengaturan" },
];

/** Who did what, when, from where. Read-only, newest first. */
export function AuditLogPage() {
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search.trim());

  const actions = $api.useQuery("get", "/api/audit-logs/actions");
  const logs = $api.useQuery(
    "get",
    "/api/audit-logs",
    {
      params: {
        query: { page, pageSize: PAGE_SIZE, search: deferredSearch || undefined, action: action === "all" ? undefined : action },
      },
    },
    { placeholderData: (prev) => prev },
  );
  const items = logs.data?.items ?? [];
  const totalPages = logs.data?.total_pages ?? 1;

  return (
    <PageContainer pageTitle="Audit log" pageDescription="Jejak aktivitas penting: siapa, melakukan apa, kapan, dan dari mana.">
      <SectionCard icon={History} title={`${logs.data?.total_items ?? 0} catatan`} bodyClassName="p-0">
        <div className="flex flex-wrap gap-2 border-b p-3">
          <Input
            className="h-9 max-w-xs"
            placeholder="Cari email pelaku atau sasaran…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={action}
            onValueChange={(v) => {
              setAction(v);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter aksi" className="w-64">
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
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-40">Waktu</TableHead>
              <TableHead>Pelaku</TableHead>
              <TableHead>Aksi</TableHead>
              <TableHead>Sasaran</TableHead>
              <TableHead className="w-36">IP</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.isLoading &&
              rangeKeys(6, "sk").map((k) => (
                <TableRow key={k}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!logs.isLoading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                  Belum ada catatan yang cocok.
                </TableCell>
              </TableRow>
            )}
            {items.map((log) => (
              <Fragment key={log.id}>
                <TableRow className="cursor-pointer" onClick={() => setOpen(open === log.id ? null : log.id)}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(log.at)}</TableCell>
                  <TableCell>{log.actorEmail ?? "—"}</TableCell>
                  <TableCell>
                    <span className="font-medium">{log.actionLabel}</span>
                    <code className="ml-2 text-xs text-muted-foreground">{log.action}</code>
                  </TableCell>
                  <TableCell>{log.target ?? "—"}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{log.ipAddress ?? "—"}</TableCell>
                  <TableCell>
                    {open === log.id ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                  </TableCell>
                </TableRow>
                {open === log.id && (
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={6}>
                      <LogDetails log={log} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>

        <div className="flex items-center justify-end gap-2 border-t p-3 text-sm text-muted-foreground">
          Halaman {page} dari {Math.max(totalPages, 1)}
          <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </SectionCard>
    </PageContainer>
  );
}

function LogDetails({ log }: { log: AuditLogResponse }) {
  return (
    <dl className="grid gap-x-6 gap-y-1 text-xs md:grid-cols-[8rem_1fr]">
      <dt className="text-muted-foreground">Perangkat</dt>
      <dd className="break-all">{log.userAgent ?? "—"}</dd>
      <dt className="text-muted-foreground">Rincian</dt>
      <dd>
        {log.details ? (
          <pre className="whitespace-pre-wrap break-all font-mono">{JSON.stringify(log.details, null, 2)}</pre>
        ) : (
          "—"
        )}
      </dd>
    </dl>
  );
}
