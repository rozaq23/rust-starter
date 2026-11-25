import { useEffect, useSyncExternalStore } from "react";

let detail: string | null = null;
const listeners = new Set<() => void>();

export const breadcrumbDetail = (): string | null => detail;

export function setBreadcrumbDetail(next: string | null): void {
  detail = next;
  for (const listener of listeners) listener();
}

export function subscribeBreadcrumbDetail(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The header's last crumb, for a record the menu cannot name. */
export const useBreadcrumbDetail = (): string | null => useSyncExternalStore(subscribeBreadcrumbDetail, breadcrumbDetail);

/** Names the open record while this page is mounted. */
export function usePublishBreadcrumbDetail(label: string | null): void {
  useEffect(() => {
    setBreadcrumbDetail(label);
    return () => setBreadcrumbDetail(null);
  }, [label]);
}
