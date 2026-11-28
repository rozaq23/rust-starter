import * as React from "react";
import { useMemo } from "react";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { X, Download } from "lucide-react";
import type { RowData } from "@tanstack/react-table";

import type { AppTable } from "./data-table-features";
import { RefreshButton } from "./refresh-button";
import { useDataTableContext } from "./data-table-context";
import { DataTableViewOptions } from "./data-table-view-options";
import { DataTableFacetedFilter } from "./data-table-faceted-filter";
import { SelectionBar } from "@/components/shared/selection-bar";

interface FacetOption {
    label: string;
    value: string;
    icon?: React.ComponentType<{ className?: string }>;
    tone?: string;
    count?: number;
}

export interface DataTableFacet {
    columnId: string;
    title: string;
    options?: FacetOption[];
    /** Forwarded to `DataTableFacetedFilter` — see its own doc for when to set this. */
    monospace?: boolean;
    /** Custom popover/renderer component to render in place of standard faceted filter. */
    customRender?: (table: any, column: any) => React.ReactNode;
}

interface BulkAction<TData extends RowData> {
    label: string;
    icon?: React.ReactNode;
    variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
    onClick: (rows: TData[]) => void;
}

interface DataTableToolbarProps<TData extends RowData> {
    table: AppTable<TData>;
        /** Column the search box filters on; omit it to hide the box where searching would mislead. */
    searchKey?: string;
    searchPlaceholder?: string;
    /** A page's own search box (server search, debounced input); always sits on row 1. */
    search?: React.ReactNode;
    /** First thing on row 1, before the search: a dated list's `DateRangeFilter`. */
    leading?: React.ReactNode;
    showTrashedToggle?: boolean;
    showTrashed?: boolean;
    onShowTrashedChange?: (show: boolean) => void;
    onExport?: () => void;
    onRefresh?: () => void;
    isRefreshing?: boolean;
    bulkActions?: BulkAction<TData>[];
    facets?: DataTableFacet[];
    filterChildren?: React.ReactNode;
    children?: React.ReactNode;
    rightActions?: React.ReactNode;
    /** Buttons for the selected rows; the selection bar shows only when this or `bulkActions` is set. */
    selectionActions?: React.ReactNode;
}

export function DataTableToolbar<TData extends RowData>({
    table,
    searchKey,
    searchPlaceholder = "Cari...",
    search: customSearch,
    leading,
    showTrashedToggle = false,
    showTrashed = false,
    onShowTrashedChange,
    onExport,
    onRefresh,
    isRefreshing,
    bulkActions,
    facets,
    filterChildren,
    children,
    rightActions,
    selectionActions,
}: DataTableToolbarProps<TData>) {
    const tableContext = useDataTableContext();
    const effectiveOnRefresh = onRefresh ?? tableContext.onRefresh;
    const effectiveIsRefreshing = isRefreshing ?? tableContext.isRefreshing ?? (effectiveOnRefresh ? tableContext.isLoading : false);

    // v9 replaced `table.getState()` with the `table.state` snapshot.
    const isFiltered = table.state.columnFilters?.length > 0;
    const selectedRows = table.getFilteredSelectedRowModel()?.rows || [];

    const search = searchKey ? (
        <SearchInput
            placeholder={searchPlaceholder}
            value={(table.getColumn(searchKey)?.getFilterValue() as string) ?? ""}
            onChange={(value) => table.getColumn(searchKey)?.setFilterValue(value)}
            className="w-[150px] lg:w-[250px]"
        />
    ) : (
        customSearch
    );

    const filters = (
        <>
            {facets?.map((facet) => {
                    const column = table.getColumn(facet.columnId);
                    if (!column) return null;
                    if (facet.customRender) {
                        return <React.Fragment key={facet.columnId}>{facet.customRender(table, column)}</React.Fragment>;
                    }
                    return (
                        <DataTableFacetedFilter
                            key={facet.columnId}
                            column={column}
                            title={facet.title}
                            options={facet.options ?? []}
                            monospace={facet.monospace}
                        />
                    );
                })}

            {filterChildren}

            {isFiltered && (
                <Button variant="ghost" onClick={() => table.resetColumnFilters()} className="h-8 px-2 lg:px-3">
                    Reset
                    <X className="ml-2 h-4 w-4" />
                </Button>
            )}

            {children}
        </>
    );

    // Bulk actions sit in the bar as buttons, like Media's, not behind a menu.
    const bulkButtons = bulkActions?.map((action) => (
        <Button
            key={action.label}
            type="button"
            variant="ghost"
            size="sm"
            className={action.variant === "destructive" ? "text-destructive hover:text-destructive" : undefined}
            onClick={() => action.onClick(selectedRows.map((row) => row.original))}
        >
            {action.icon}
            {action.label}
        </Button>
    ));

    const tools = (
        <>
            {onExport && (
                <Button variant="outline" size="sm" className="h-8" onClick={onExport}>
                    <Download className="mr-2 h-4 w-4" />
                    Export
                </Button>
            )}
            {effectiveOnRefresh && <RefreshButton onRefresh={effectiveOnRefresh} isRefreshing={effectiveIsRefreshing} />}
            {rightActions}
            <DataTableViewOptions
                table={table}
                showTrashedToggle={showTrashedToggle}
                showTrashed={showTrashed}
                onShowTrashedChange={onShowTrashedChange}
            />
        </>
    );

    const hasFilters = Boolean(facets?.length || filterChildren || children || isFiltered);
    const hasSelectionActions = Boolean(selectionActions || bulkActions?.length);

    // One layout for every list: search + tools, then filters; the selection bar floats at the bottom.
    return (
        <div className="space-y-2 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                {leading}
                {search}
                <div className="ml-auto flex flex-wrap items-center gap-2">{tools}</div>
            </div>
            {hasFilters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
            {hasSelectionActions && (
                <SelectionBar count={selectedRows.length} onClear={() => table.resetRowSelection()}>
                    {bulkButtons}
                    {selectionActions}
                </SelectionBar>
            )}
        </div>
    );
}
