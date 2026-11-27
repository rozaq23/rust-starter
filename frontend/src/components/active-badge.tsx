import { Badge } from "@/components/ui/badge";

/** Aktif / Nonaktif, the two-value set every list page repeats, as a status stamp. */
export type ActiveState = "AKTIF" | "NONAKTIF";

export const ACTIVE_LABEL: Record<ActiveState, string> = {
  AKTIF: "Aktif",
  NONAKTIF: "Nonaktif",
};

export const ACTIVE_VARIANT = { AKTIF: "success", NONAKTIF: "muted" } as const;

export function ActiveBadge({ active, className }: { active: boolean; className?: string }) {
  const state: ActiveState = active ? "AKTIF" : "NONAKTIF";
  return (
    <Badge variant={ACTIVE_VARIANT[state]} className={className}>
      {ACTIVE_LABEL[state]}
    </Badge>
  );
}
