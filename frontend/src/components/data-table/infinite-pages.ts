import { useEffect, useState } from "react";

/** Rows per scroll step, client reveal and server page alike. */
export const INFINITE_PAGE_SIZE = 50;

/** Records one fetched page; page 1 means the list restarted, so every other page goes. */
export function storePage<T>(pages: ReadonlyMap<number, readonly T[]>, page: number, rows: readonly T[]) {
  const next = page === 1 ? new Map<number, readonly T[]>() : new Map(pages);
  next.set(page, rows);
  return next;
}

/** Pages 1..`upTo` in order, de-duplicated by id: a row shifting across a boundary shows once. */
export function flattenPages<T>(
  pages: ReadonlyMap<number, readonly T[]>,
  upTo: number,
  getRowId: (row: T, index: number) => string,
): T[] {
  const seen = new Set<string>();
  const rows: T[] = [];
  for (const page of [...pages.keys()].toSorted((a, b) => a - b)) {
    if (page > upTo) continue;
    for (const row of pages.get(page) ?? []) {
      const key = getRowId(row, rows.length);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
    }
  }
  return rows;
}

/** Contiguous pages only (a deep link restarts at 1), and never the same rows twice. */
export function shouldStorePage<T>(pages: ReadonlyMap<number, readonly T[]>, page: number, rows: readonly T[]): boolean {
  if (page !== 1 && !pages.has(page - 1)) return false;
  const held = pages.get(page);
  // Compared by element: a caller's `?? []` is a new array each render and must not loop.
  return !held || held.length !== rows.length || held.some((row, i) => row !== rows[i]);
}

interface InfinitePagesOptions<T> {
  /** The 1-based page the caller currently fetches. */
  page: number;
  /** That page's rows; kept only once `isLoading` is false, so a mid-fetch value never lands. */
  rows: readonly T[];
  isLoading: boolean;
  /** Any change (filters, page size) starts the list over. */
  resetKey: string;
  getRowId: (row: T, index: number) => string;
  onPageChange: (page: number) => void;
}

/** Every page fetched so far, in order; the caller then only advances `page` on scroll. */
export function useInfinitePages<T>({ page, rows, isLoading, resetKey, getRowId, onPageChange }: InfinitePagesOptions<T>): T[] {
  const [pages, setPages] = useState<ReadonlyMap<number, readonly T[]>>(new Map());
  const [seenKey, setSeenKey] = useState(resetKey);
  let current = pages;
  if (resetKey !== seenKey) {
    setSeenKey(resetKey);
    current = new Map();
    setPages(current);
  }
  if (!isLoading && shouldStorePage(current, page, rows)) {
    current = storePage(current, page, rows);
    setPages(current);
  }
  const noPagesYet = current.size === 0;

  useEffect(() => {
    // A deep-linked page would leave the rows above it missing, so the list restarts.
    if (page !== 1 && noPagesYet) onPageChange(1);
  }, [page, noPagesYet, onPageChange]);

  return flattenPages(current, page, getRowId);
}
