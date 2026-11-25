import { flexRender } from "@tanstack/react-table";
import type { RowData } from "@tanstack/react-table";
import * as React from "react";
import { Fragment } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { AppTable as TanStackTable } from "./data-table-features";
import type { RowGroupHead } from "./row-groups";

/** Columns that answer "when", not "what": a timestamp makes every row in a log look alike. */
const TEMPORAL_COLUMN_IDS = new Set([
  "time",
  "date",
  "date",
  "entryDate",
  "createdAt",
  "orderedAt",
  "occurredAt",
]);

/** Phone presentation: one card per row, from the same table instance: docs/code-notes/admin-data-table.md#row-stack */
export function DataTableRowStack<T extends RowData>({
  table,
  emptyMessage,
  isLoading = false,
  onRowClick,
  rowClassName,
  groupHeads,
}: {
  table: TanStackTable<T>;
  emptyMessage: React.ReactNode;
  isLoading?: boolean;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  /** Headings to draw above the rows that open a group. */
  groupHeads?: Map<string, RowGroupHead> | null;
}) {
  const rows = table.getRowModel().rows;

  if (isLoading && rows.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={`stack-skeleton-${i}`} className="rounded-md border p-3 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-md border p-6 text-center text-sm text-muted-foreground animate-in fade-in duration-300 motion-reduce:animate-none">{emptyMessage}</div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row) => {
        const cells = row.getVisibleCells();
        // `select` is a control, not data, so it sits with the title rather than the field list.
        const selectCell = cells.find((c) => c.column.id === "select");
        const dataCells = cells.filter((c) => c.column.id !== "select");
        const titleCell = dataCells.find((c) => !TEMPORAL_COLUMN_IDS.has(c.column.id)) ?? dataCells[0];
        const restCells = dataCells.filter((c) => c.id !== titleCell?.id);
        const head = groupHeads?.get(row.id);

        return (
          <Fragment key={row.id}>
          {head && (
            <p className="px-1 pt-2 text-xs font-semibold">
              {head.label}
              <span className="ml-2 font-normal text-muted-foreground tabular-nums">{head.count}</span>
            </p>
          )}
          <div
            data-state={row.getIsSelected() && "selected"}
            className={cn("rounded-md border p-3 transition-[border-color,scale] duration-200 ease-out animate-in fade-in slide-in-from-bottom-1 motion-reduce:animate-none data-[state=selected]:border-primary", onRowClick && "motion-safe:active:scale-[0.99]", rowClassName?.(row.original))}
            onClick={
              onRowClick
                ? (e) => {
                    if ((e.target as HTMLElement).closest("button, a, input, label, [role='checkbox']")) return;
                    onRowClick(row.original);
                  }
                : undefined
            }
          >
            <div className="flex items-start gap-2">
              {selectCell && (
                <div className="shrink-0 pt-0.5">
                  {flexRender(selectCell.column.columnDef.cell, selectCell.getContext())}
                </div>
              )}
              {titleCell && (
                <div className="min-w-0 flex-1 text-sm font-medium">
                  {flexRender(titleCell.column.columnDef.cell, titleCell.getContext())}
                </div>
              )}
            </div>

            {restCells.length > 0 && (
              <dl className="mt-2 flex flex-col gap-1 border-t pt-2">
                {restCells.map((cell) => (
                  <div key={cell.id} className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-xs text-muted-foreground">
                      {headerTextOf(cell.column.id, table)}
                    </dt>
                    <dd className="min-w-0 text-right text-xs">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/** A readable field label: a string header as-is, otherwise the column id humanised. */
function headerTextOf<T extends RowData>(columnId: string, table: TanStackTable<T>): string {
  const header = table.getColumn(columnId)?.columnDef.header;
  if (typeof header === "string") return header;
  return humanizeColumnId(columnId);
}

/** `statusKepegawaian` -> "Status Kepegawaian"; `qty_picked` -> "Qty Picked". */
function humanizeColumnId(columnId: string): string {
  const spaced = columnId
    .replaceAll(/[_-]+/g, " ")
    .replaceAll(/([a-z\d])([A-Z])/g, "$1 $2")
    .trim();
  return spaced.replaceAll(/\b\w/g, (c) => c.toUpperCase());
}
