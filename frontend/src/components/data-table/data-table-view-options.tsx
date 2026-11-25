import { SlidersHorizontal, Eye, EyeOff } from "lucide-react";

import type { RowData } from "@tanstack/react-table";

import type { AppTable } from "./data-table-features";

import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface DataTableViewOptionsProps<TData extends RowData> {
    table: AppTable<TData>;
    showTrashedToggle?: boolean;
    showTrashed?: boolean;
    onShowTrashedChange?: (show: boolean) => void;
}

/** The column name: `meta.label`, then a string `header`, then `id` as the last net. */
function columnLabel(column: { id: string; columnDef: { header?: unknown; meta?: unknown } }): string {
    const label = (column.columnDef.meta as { label?: string } | undefined)?.label;
    if (label) return label;
    return typeof column.columnDef.header === "string" ? column.columnDef.header : column.id;
}

export function DataTableViewOptions<TData extends RowData>({
    table,
    showTrashedToggle = false,
    showTrashed = false,
    onShowTrashedChange,
}: DataTableViewOptionsProps<TData>) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    size="icon"
                    className="ml-auto hidden h-8 w-8 lg:flex"
                    aria-label="Tampilan"
                    title="Tampilan"
                >
                    <SlidersHorizontal className="h-4 w-4" />
                    <span className="sr-only">Tampilan</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[180px]">
                {/* Show Trashed toggle */}
                {showTrashedToggle && onShowTrashedChange && (
                    <>
                        <DropdownMenuCheckboxItem
                            checked={showTrashed}
                            onCheckedChange={onShowTrashedChange}
                        >
                            {showTrashed ? (
                                <EyeOff className="mr-2 h-4 w-4" />
                            ) : (
                                <Eye className="mr-2 h-4 w-4" />
                            )}
                            Data Terhapus
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuSeparator />
                    </>
                )}

                <DropdownMenuLabel className="font-normal text-xs text-muted-foreground uppercase tracking-wider">
                    Kolom
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {table
                    .getAllColumns()
                    .filter(
                        (column) =>
                            column.accessorFn !== undefined && column.getCanHide()
                    )
                    .map((column) => {
                        return (
                            <DropdownMenuCheckboxItem
                                key={column.id}
                                className="capitalize"
                                checked={column.getIsVisible()}
                                onCheckedChange={(value) => column.toggleVisibility(!!value)}
                            >
                                {columnLabel(column)}
                            </DropdownMenuCheckboxItem>
                        );
                    })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
