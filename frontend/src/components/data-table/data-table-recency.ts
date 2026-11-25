/** Row fields meaning "when this came into being", most authoritative first. */
const RECENCY_FIELDS = ["createdAt", "created_at", "created", "dibuatPada", "date", "orderedAt", "occurredAt", "updatedAt", "updated_at"] as const;

/** Comparable timestamp for a row, or null when the row carries no usable recency field. */
function recencyOf(row: unknown): number | null {
    if (row === null || typeof row !== "object") return null;
    for (const field of RECENCY_FIELDS) {
        const raw = (row as Record<string, unknown>)[field];
        if (typeof raw !== "string" && typeof raw !== "number" && !(raw instanceof Date)) continue;
        const t = new Date(raw).getTime();
        if (!Number.isNaN(t)) return t;
    }
    return null;
}

/** Default list order is newest first, applied to the data: docs/code-notes/admin-data-table.md#default-recency-sort */
export function orderByRecency<T>(
    data: readonly T[],
    { disabled, hasUserSort }: { disabled: boolean; hasUserSort: boolean },
): readonly T[] {
    if (disabled || hasUserSort) return data;
    const stamped = data.map((row, index) => ({ row, index, at: recencyOf(row) }));
    if (stamped.every((r) => r.at === null)) return data;
    return stamped
        .sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity) || a.index - b.index)
        .map((r) => r.row);
}
