import { flexRender, useTable } from '@tanstack/react-table';
// v9 renamed `VisibilityState` to `ColumnVisibilityState`; aliased so the prop reads as before.
import type { ColumnDef, ColumnFiltersState, ColumnVisibilityState as VisibilityState, OnChangeFn, RowData } from '@tanstack/react-table';
import { Loader2 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as React from "react";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";

import { dataTableFeatures } from "./data-table-features";
import type { DataTableFeatures } from "./data-table-features";
import { DataTableRowStack } from "./data-table-row-stack";
import { DataTableProvider } from "./data-table-context";
import { TABLE_HEAD_CLASS, useStickyTableHead } from "./sticky-table-head";
import { useInfinitePages } from "./infinite-pages";
import { InfiniteScrollSentinel } from "./infinite-scroll";
import { MotionTableRow } from "./motion-table-row";

interface ServerDataTableProps<T extends RowData> {
    columns: ColumnDef<DataTableFeatures, T, any>[];
    data: T[];
    /** Total row count from the server (X-Total-Count). */
    total: number;
    /** 1-based current page. */
    page: number;
    limit: number;
    isLoading?: boolean;
    onRefresh?: () => void;
    isRefreshing?: boolean;
    /** Asked for the next page as the user scrolls, and for page 1 when the list restarts. */
    onPageChange: (page: number) => void;
    /** Stable row id — required for row selection to survive refetches. */
    getRowId?: (row: T, index: number) => string;
    initialColumnVisibility?: VisibilityState;
    /** Controlled column filters. */
    columnFilters?: ColumnFiltersState;
    onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
    /** Toolbar render-prop — same contract as `DataTable`, so `DataTableToolbar` works here too. */
    children?: (table: ReturnType<typeof useTable<DataTableFeatures, T>>) => React.ReactNode;
    /** Row click (e.g. open a detail page). The select checkbox stops propagation, so it stays usable. */
    onRowClick?: (row: T) => void;
    /** Shown when the server returns no rows. */
    emptyMessage?: React.ReactNode;
}

/** Table with SERVER-driven filtering; it keeps every fetched page and loads the next on scroll. */
export function ServerDataTable<T extends RowData>({
    columns,
    data,
    total,
    page,
    limit,
    isLoading = false,
    onRefresh,
    isRefreshing,
    onPageChange,
    getRowId,
    initialColumnVisibility = {},
    columnFilters,
    onColumnFiltersChange,
    children,
    onRowClick,
    emptyMessage = "Tidak ada data.",
}: ServerDataTableProps<T>) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>(initialColumnVisibility);
    const [rowSelection, setRowSelection] = React.useState({});
    const tableRef = React.useRef<HTMLTableElement>(null);
    useStickyTableHead(tableRef);

    const rows = useInfinitePages({
        page,
        rows: data,
        isLoading,
        resetKey: `${JSON.stringify(columnFilters ?? [])}|${limit}`,
        getRowId: getRowId ?? ((_row: T, index: number) => String(index)),
        onPageChange,
    });
    const loadNextPage = React.useCallback(() => onPageChange(page + 1), [onPageChange, page]);

    const table = useTable({
  // The same feature set as `DataTable`, so the shared toolbar takes one instance type.
        features: dataTableFeatures,
        data: rows,
        columns,
        state: { columnVisibility, rowSelection, ...(columnFilters ? { columnFilters } : {}) },
        getRowId,
        enableRowSelection: true,
        onColumnVisibilityChange: setColumnVisibility,
        onRowSelectionChange: setRowSelection,
  // v8's top-level `onStateChange` is gone in v9; this table never used it.
        onColumnFiltersChange,
        manualPagination: true,
        manualFiltering: true,
        manualSorting: true,
        pageCount: totalPages,
    });

    return (
        <DataTableProvider value={{ isLoading, onRefresh, isRefreshing }}>
            <div className="space-y-3">
                {children?.(table)}
                <div className="relative hidden rounded-md border shadow-(--shadow-card) overflow-x-auto md:block">
                    {isLoading && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px] animate-in fade-in duration-200 motion-reduce:animate-none">
                            <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        </div>
                    )}
                    <Table ref={tableRef}>
                        <TableHeader className={TABLE_HEAD_CLASS}>
                            {table.getHeaderGroups().map((hg) => (
                                <TableRow key={hg.id}>
                                    {hg.headers.map((header) => (
                                        <TableHead key={header.id}>
                                            {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {isLoading && table.getRowModel().rows.length === 0 ? (
                                Array.from({ length: Math.min(limit || 5, 8) }).map((_, i) => (
                                    <TableRow key={`skeleton-row-${i}`}>
                                        {columns.map((_, j) => (
                                            <TableCell key={`skeleton-cell-${j}`}>
                                                <Skeleton className="my-1 h-4 w-full" />
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            ) : table.getRowModel().rows.length > 0 ? (
                                <AnimatePresence>
                                {table.getRowModel().rows.map((row, index) => (
                                    <MotionTableRow
                                        key={row.id}
                                        index={index}
                                        clickable={Boolean(onRowClick)}
                                        data-state={row.getIsSelected() ? "selected" : undefined}
                                        onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                                    >
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell
                                                key={cell.id}
                                                // The whole select cell toggles the tick; a near-miss must not open the detail.
                                                onClick={
                                                    cell.column.id === "select"
                                                        ? (e) => {
                                                              e.stopPropagation();
                                                              row.toggleSelected();
                                                          }
                                                        : undefined
                                                }
                                            >
                                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                            </TableCell>
                                        ))}
                                    </MotionTableRow>
                                ))}
                                </AnimatePresence>
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={columns.length} className="h-24 text-center animate-in fade-in duration-300 motion-reduce:animate-none">
                                        {emptyMessage}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <div className="md:hidden">
                    <DataTableRowStack
                        table={table}
                        emptyMessage={emptyMessage}
                        isLoading={isLoading}
                        onRowClick={onRowClick}
                    />
                </div>

                <div className="text-xs tabular-nums text-muted-foreground">
                    {`${rows.length.toLocaleString("id-ID")} dari ${total.toLocaleString("id-ID")}`}
                </div>
                {/* Shown while pages remain, not only mid-fetch, so the reader knows more is coming. */}
                <InfiniteScrollSentinel onReach={loadNextPage} disabled={isLoading || page >= totalPages} loading={page < totalPages} />
            </div>
        </DataTableProvider>
    );
}
