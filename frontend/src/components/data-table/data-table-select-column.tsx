import type { ColumnDef, RowData } from "@tanstack/react-table";

import { Checkbox } from "@/components/ui/checkbox";

import type { DataTableFeatures } from "./data-table-features";

/** The leading row-selection column that powers the toolbar's bulk actions; spread it first. */
export function selectColumn<TData extends RowData>(): ColumnDef<DataTableFeatures, TData> {
  return {
    id: "select",
    enableSorting: false,
    enableHiding: false,
    header: ({ table }) => (
      // v9 redefined `getIsSomePageRowsSelected()` as "at least one", so this order is load-bearing.
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() && "indeterminate")
        }
        onCheckedChange={(v) => table.toggleAllPageRowsSelected(v === true)}
        aria-label="Pilih semua baris"
        className="translate-y-[2px]"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(v) => row.toggleSelected(v === true)}
        onClick={(e) => e.stopPropagation()}
        aria-label="Pilih baris"
        className="translate-y-[2px]"
      />
    ),
  };
}
