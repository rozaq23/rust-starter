/** Table types pre-bound to this app's feature set — import them here, not from the library. */
import type {
    ColumnDef as LibColumnDef,
    RowData,
} from "@tanstack/react-table";

import type { AppTable, DataTableFeatures } from "./data-table-features";

/** Re-exported verbatim; deliberately narrow: docs/code-notes/admin-data-table.md#v9-column-def-aliases */
export type { ColumnFiltersState, OnChangeFn, RowData } from "@tanstack/react-table";

/** `ColumnDef` with the app's feature set already applied: `ColumnDef<MyRow>` as it read in v8. */
export type ColumnDef<TData extends RowData, TValue = unknown> = LibColumnDef<
    DataTableFeatures,
    TData,
    TValue
>;

/** The instance handed to the `children` render-prop — the React wrapper, which carries `state`. */
export type Table<TData extends RowData> = AppTable<TData>;
