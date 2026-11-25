import {
    columnFacetingFeature,
    columnFilteringFeature,
    columnVisibilityFeature,
    createFacetedRowModel,
    createFacetedUniqueValues,
    createFilteredRowModel,
    createPaginatedRowModel,
    createSortedRowModel,
    filterFn_includesString,
    rowPaginationFeature,
    rowSelectionFeature,
    rowSortingFeature,
    sortFn_alphanumeric,
    sortFn_datetime,
    sortFn_text,
    tableFeatures,
} from "@tanstack/react-table";
import type { Column, ReactTable, RowData } from "@tanstack/react-table";

/** The one feature set every table is built from: docs/code-notes/admin-data-table.md#v9-feature-set */
export const dataTableFeatures = tableFeatures({
    columnFacetingFeature,
    columnFilteringFeature,
    columnVisibilityFeature,
    rowPaginationFeature,
    rowSelectionFeature,
    rowSortingFeature,
    facetedRowModel: createFacetedRowModel(),
    facetedUniqueValues: createFacetedUniqueValues(),
    filteredRowModel: createFilteredRowModel(),
    paginatedRowModel: createPaginatedRowModel(),
    sortedRowModel: createSortedRowModel(),
        /** v9 tree-shakes the built-ins and resolves them BY NAME: docs/code-notes/admin-data-table.md#v9-function-registries */
    filterFns: { includesString: filterFn_includesString },
    sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, datetime: sortFn_datetime },
});

export type DataTableFeatures = typeof dataTableFeatures;

/** `Table`/`Column` pre-bound to the feature set: docs/code-notes/admin-data-table.md#v9-column-def-aliases */
export type AppTable<TData extends RowData> = ReactTable<DataTableFeatures, TData>;
export type AppColumn<TData extends RowData, TValue = unknown> = Column<DataTableFeatures, TData, TValue>;
