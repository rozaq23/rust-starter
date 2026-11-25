import * as React from "react";

export interface DataTableContextValue {
  isLoading?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

const DataTableContext = React.createContext<DataTableContextValue>({});

export function DataTableProvider({
  value,
  children,
}: {
  value: DataTableContextValue;
  children: React.ReactNode;
}) {
  return <DataTableContext.Provider value={value}>{children}</DataTableContext.Provider>;
}

export function useDataTableContext() {
  return React.useContext(DataTableContext);
}
