import { Link } from "@tanstack/react-router";

import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react";

export type StatTone = "brand" | "warning" | "good" | "neutral" | "info" | "danger";

/** One hue per tone, each with a `dark:` variant. */
export const TONE: Record<StatTone, { chip: string; value: string }> = {
  brand: { chip: "bg-primary/10 text-primary", value: "" },
  warning: { chip: "bg-amber-500/15 text-amber-600 dark:text-amber-400", value: "text-amber-600 dark:text-amber-400" },
  good: { chip: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", value: "" },
  neutral: { chip: "bg-muted text-muted-foreground", value: "" },
  info: { chip: "bg-blue-500/15 text-blue-600 dark:text-blue-400", value: "text-blue-600 dark:text-blue-400" },
  danger: { chip: "bg-red-500/15 text-red-600 dark:text-red-400", value: "text-red-600 dark:text-red-400" },
};

/** A one-line informational metric card: `[icon chip] [label] [number]`, ±44px tall. */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  to,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: StatTone;
  /** Bila diisi, seluruh kartu jadi tautan. */
  to?: string;
}) {
  const tc = TONE[tone];
  const body = (
    <>
      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", tc.chip)}>
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{label}</span>
      <span className={cn("shrink-0 text-lg font-semibold leading-none tabular-nums", tc.value)}>{value}</span>
    </>
  );
  const shell = "flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2";

  if (to) {
    return (
      <Link to={to} className={cn(shell, "transition-[background-color,scale] hover:bg-accent/50 duration-200 ease-out motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98]")}>
        {body}
      </Link>
    );
  }
  return <div className={shell}>{body}</div>;
}
