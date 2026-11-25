import type { RowData } from "@tanstack/react-table";

import { cn } from "@/lib/utils";

import type { AppTable } from "./data-table-features";

interface DataTableRowCountProps<TData extends RowData> {
    table: AppTable<TData>;
    className?: string;
}

/** The "17 dari 17" footer line — information, not navigation, so both footers share it. */
export function DataTableRowCount<TData extends RowData>({
    table,
    className,
}: DataTableRowCountProps<TData>) {
    const selectedCount = table.getFilteredSelectedRowModel().rows.length;
    const rowCount = table.getFilteredRowModel().rows.length;
    /** Rows actually rendered right now — the page's slice, or everything when there is no pager. */
    const shownCount = table.getRowModel().rows.length;
    /** Unfiltered size, so an active filter can say what it narrowed down from. */
    const totalCount = table.getCoreRowModel().rows.length;
    const isFiltered = rowCount !== totalCount;
    const n = (v: number) => v.toLocaleString("id-ID");

    return (
        <div className={cn("text-xs tabular-nums text-muted-foreground", className)}>
            {selectedCount > 0
                ? `${n(selectedCount)} dari ${n(rowCount)} dipilih`
                : isFiltered
                  ? `${n(shownCount)} dari ${n(rowCount)} hasil filter (total ${n(totalCount)})`
                  : `${n(shownCount)} dari ${n(totalCount)}`}
        </div>
    );
}
