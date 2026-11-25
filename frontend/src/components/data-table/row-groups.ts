/** A group heading to draw above one row. */
export type RowGroupHead = { label: string; count: number };

type GroupedRow<T> = { id: string; original: T };

/** The rows that open a group, keyed by row id; counts come from every filtered row, not just the shown ones. */
export function rowGroupHeads<T>(
  shown: readonly GroupedRow<T>[],
  filtered: readonly { original: T }[],
  groupBy: (row: T) => string,
): Map<string, RowGroupHead> {
  const counts = new Map<string, number>();
  for (const r of filtered) {
    const label = groupBy(r.original);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const heads = new Map<string, RowGroupHead>();
  let previous: string | null = null;
  for (const r of shown) {
    const label = groupBy(r.original);
    if (label !== previous) heads.set(r.id, { label, count: counts.get(label) ?? 0 });
    previous = label;
  }
  return heads;
}
