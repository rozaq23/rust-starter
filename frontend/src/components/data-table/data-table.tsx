import { flexRender, useTable } from '@tanstack/react-table';
// v9 renamed `VisibilityState` to `ColumnVisibilityState`; aliased so the props read as before.
import type { ColumnDef, ColumnFiltersState, ColumnVisibilityState as VisibilityState, OnChangeFn, PaginationState, RowData, RowSelectionState, SortingState } from '@tanstack/react-table';
import { Loader2 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as React from "react";

import { dataTableFeatures } from "./data-table-features";
import type { DataTableFeatures } from "./data-table-features";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";

import { orderByRecency } from "./data-table-recency";

import { DataTableRowCount } from "./data-table-row-count";
import { DataTableRowStack } from "./data-table-row-stack";
import { DataTableProvider } from "./data-table-context";
import { TABLE_HEAD_CLASS, useStickyTableHead } from "./sticky-table-head";
import { InfiniteScrollSentinel } from "./infinite-scroll";
import { MotionTableRow } from "./motion-table-row";
import { rowGroupHeads } from "./row-groups";
import { INFINITE_PAGE_SIZE } from "./infinite-pages";

/** Rows added per scroll step; every list table scrolls instead of paging. */

interface DataTableProps<TData extends RowData> {
    // v9's `useTable` has no TValue parameter, so the old `<TData, TValue>` pair collapses here.
    columns: ColumnDef<DataTableFeatures, TData, any>[];
    data: readonly TData[];
    searchKey?: string;
        /** A string for the common case; a ReactNode when the empty state must explain itself. */
    emptyMessage?: React.ReactNode;
    initialColumnVisibility?: VisibilityState;
    initialColumnFilters?: ColumnFiltersState;
    /** Optional controlled filters, used when the server must receive every active filter. */
    columnFilters?: ColumnFiltersState;
    onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
    isLoading?: boolean;
    onRefresh?: () => void;
    isRefreshing?: boolean;
        /** Opts out of the newest-first re-sort, for a list already in its required order. */
    disableDefaultRecencySort?: boolean;
        /** Renders every row and drops the pager, for a queue that must be seen whole: docs/code-notes/admin-data-table.md#show-all-rows */
    showAllRows?: boolean;
        /** Opt-in row click: rows render clickable and fire this with the row's data. */
    onRowClick?: (row: TData) => void;
        /** Extra classes per row, e.g. a tint by category; applied to the table row and the phone card. */
    rowClassName?: (row: TData) => string | undefined;
        /** Stable row identity for row-selection state, so a refetch keeps the ticks. */
    getRowId?: (row: TData, index: number) => string;
        /** Optional controlled ticks, for a page that must read which rows are chosen. */
    rowSelection?: RowSelectionState;
    onRowSelectionChange?: OnChangeFn<RowSelectionState>;
        /** Rows that may be ticked; the rest show a disabled box. */
    canSelectRow?: (row: TData) => boolean;
        /** Draws a heading row whenever this value changes; rows must already be ordered by it. */
    groupBy?: (row: TData) => string;
    children?: (table: ReturnType<typeof useTable<DataTableFeatures, TData>>) => React.ReactNode;
}

export function DataTable<TData extends RowData>({
    columns,
    data,
    emptyMessage = "Tidak ada data.",
    initialColumnVisibility = {},
    initialColumnFilters = [],
    columnFilters: controlledColumnFilters,
    onColumnFiltersChange,
    isLoading = false,
    onRefresh,
    isRefreshing,
    disableDefaultRecencySort = false,
    showAllRows = false,
    onRowClick,
    rowClassName,
    getRowId,
    rowSelection: controlledRowSelection,
    onRowSelectionChange,
    canSelectRow,
    groupBy,
    children,
}: DataTableProps<TData>) {
    const [sorting, setSorting] = React.useState<SortingState>([]);
    const tableRef = React.useRef<HTMLTableElement>(null);
    useStickyTableHead(tableRef);
    const [internalColumnFilters, setInternalColumnFilters] =
        React.useState<ColumnFiltersState>(initialColumnFilters);
    const columnFilters = controlledColumnFilters ?? internalColumnFilters;
    const handleColumnFiltersChange = onColumnFiltersChange ?? setInternalColumnFilters;
    const [columnVisibility, setColumnVisibility] =
        React.useState<VisibilityState>(initialColumnVisibility);
    const [internalRowSelection, setInternalRowSelection] = React.useState<RowSelectionState>({});
    const rowSelection = controlledRowSelection ?? internalRowSelection;
    const infinite = !showAllRows;
    const [infinitePaging, setInfinitePaging] = React.useState<PaginationState>({ pageIndex: 0, pageSize: INFINITE_PAGE_SIZE });
    const showMore = React.useCallback(
        () => setInfinitePaging((prev) => ({ pageIndex: 0, pageSize: prev.pageSize + INFINITE_PAGE_SIZE })),
        [],
    );

    const initialVisibilityStr = JSON.stringify(initialColumnVisibility);
    const initialColumnFiltersStr = JSON.stringify(initialColumnFilters);

    React.useEffect(() => {
        setColumnVisibility(JSON.parse(initialVisibilityStr));
    }, [initialVisibilityStr]);

    React.useEffect(() => {
        if (controlledColumnFilters === undefined) {
            setInternalColumnFilters(JSON.parse(initialColumnFiltersStr));
        }
    }, [controlledColumnFilters, initialColumnFiltersStr]);

    /** Default order = newest first. */
    const orderedData = React.useMemo(
        () =>
            orderByRecency(data, {
                disabled: disableDefaultRecencySort,
                hasUserSort: sorting.length > 0,
            }),
        [data, sorting, disableDefaultRecencySort],
    );

    const table = useTable({
    // No cast: v9's `data` option is `readonly TData[]`, exactly what `orderByRecency` returns.
        features: dataTableFeatures,
        data: orderedData,
        columns,
  // `undefined` leaves each feature's own default in place, so a plain table is unchanged.
        initialState: showAllRows
            ? { pagination: { pageIndex: 0, pageSize: Number.POSITIVE_INFINITY } }
            : undefined,
        state: {
            sorting,
            columnFilters,
            columnVisibility,
            rowSelection,
            ...(infinite ? { pagination: infinitePaging } : {}),
        },
  // Infinite mode keeps page 0 and only grows the page, so a reset never jumps the user back.
        ...(infinite ? { onPaginationChange: () => {} } : {}),
        enableRowSelection: canSelectRow ? (row) => canSelectRow(row.original) : true,
        getRowId,
        onSortingChange: setSorting,
        onColumnFiltersChange: handleColumnFiltersChange,
        onColumnVisibilityChange: setColumnVisibility,
        onRowSelectionChange: onRowSelectionChange ?? setInternalRowSelection,
    });

    const hasMoreRows = table.getRowModel().rows.length < table.getFilteredRowModel().rows.length;
    // A column sort reorders across groups, so headings would repeat; they show only in group order.
    const groupHeads =
        groupBy && sorting.length === 0
            ? rowGroupHeads(table.getRowModel().rows, table.getFilteredRowModel().rows, groupBy)
            : null;

    return (
        <DataTableProvider value={{ isLoading, onRefresh, isRefreshing }}>
            <div className="space-y-4">
                {children?.(table)}
                <div className="relative hidden rounded-md border shadow-(--shadow-card) overflow-x-auto md:block">
                    {isLoading && table.getRowModel().rows?.length > 0 && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px] animate-in fade-in duration-200 motion-reduce:animate-none">
                            <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        </div>
                    )}
                    <Table ref={tableRef}>
                        <TableHeader className={TABLE_HEAD_CLASS}>
                            {table.getHeaderGroups().map((headerGroup) => (
                                <TableRow key={headerGroup.id}>
                                    {headerGroup.headers.map((header) => (
                                        <TableHead key={header.id} colSpan={header.colSpan}>
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext()
                                                )}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {isLoading && (!table.getRowModel().rows || table.getRowModel().rows.length === 0) ? (
                                Array.from({ length: 5 }).map((_, i) => (
                                    <TableRow key={`skeleton-row-${i}`}>
                                        {columns.map((_, j) => (
                                            <TableCell key={`skeleton-cell-${j}`}>
                                                <Skeleton className="my-1 h-4 w-full" />
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            ) : table.getRowModel().rows?.length ? (
                                <AnimatePresence>
                                {table.getRowModel().rows.flatMap((row, index) => [
                                    ...(groupHeads?.has(row.id)
                                        ? [
                                              <TableRow key={`group-${row.id}`} className="bg-muted/40 hover:bg-muted/40">
                                                  <TableCell colSpan={row.getVisibleCells().length} className="py-1.5 text-xs font-semibold">
                                                      {groupHeads.get(row.id)!.label}
                                                      <span className="ml-2 font-normal text-muted-foreground tabular-nums">
                                                          {groupHeads.get(row.id)!.count}
                                                      </span>
                                                  </TableCell>
                                              </TableRow>,
                                          ]
                                        : []),
                                    <MotionTableRow
                                        key={row.id}
                                        index={index}
                                        clickable={Boolean(onRowClick)}
                                        data-state={row.getIsSelected() ? "selected" : undefined}
                                        className={rowClassName?.(row.original)}
                                        onClick={
                                            onRowClick
                                                ? (e) => {
                                                      if ((e.target as HTMLElement).closest("button, a, input, label, [role='checkbox']")) return;
                                                      onRowClick(row.original);
                                                  }
                                                : undefined
                                        }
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
                                                {flexRender(
                                                    cell.column.columnDef.cell,
                                                    cell.getContext()
                                                )}
                                            </TableCell>
                                        ))}
                                    </MotionTableRow>,
                                ])}
                                </AnimatePresence>
                            ) : (
                                <TableRow>
                                    <TableCell
                                        colSpan={columns.length}
                                        className="h-24 text-center animate-in fade-in duration-300 motion-reduce:animate-none"
                                    >
                                        {emptyMessage}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <div className="md:hidden">
                    <DataTableRowStack table={table} emptyMessage={emptyMessage} isLoading={isLoading} onRowClick={onRowClick} rowClassName={rowClassName} groupHeads={groupHeads} />
                </div>
                <DataTableRowCount table={table} className="px-2 py-4" />
                {infinite && (
                    <InfiniteScrollSentinel
                        onReach={showMore}
                        disabled={!hasMoreRows}
                        // Shown while rows remain, so the reader knows the list goes on.
                        loading={hasMoreRows}
                    />
                )}
            </div>
        </DataTableProvider>
    );
}
