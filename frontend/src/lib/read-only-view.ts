import { createContext, useContext } from "react";

/** True inside a view-only frame (e.g. the Kartu Stok document dialog): hide actions, back links and inputs. */
export const ReadOnlyViewContext = createContext(false);

export const useReadOnlyView = (): boolean => useContext(ReadOnlyViewContext);
