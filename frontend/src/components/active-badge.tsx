import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Aktif / Nonaktif, the two-value set every list page repeats — emerald for Aktif. */
export type ActiveState = "AKTIF" | "NONAKTIF";

export const ACTIVE_LABEL: Record<ActiveState, string> = {
  AKTIF: "Aktif",
  NONAKTIF: "Nonaktif",
};

export const ACTIVE_TONE: Record<ActiveState, string> = {
  AKTIF: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  NONAKTIF: "bg-slate-500/15 text-slate-600 dark:text-slate-400",
};

export function ActiveBadge({ active, className }: { active: boolean; className?: string }) {
  const state: ActiveState = active ? "AKTIF" : "NONAKTIF";
  return <Badge className={cn("border-transparent", ACTIVE_TONE[state], className)}>{ACTIVE_LABEL[state]}</Badge>;
}
