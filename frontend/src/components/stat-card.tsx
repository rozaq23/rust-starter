import { Link } from "@tanstack/react-router";

import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react";

export type StatTone = "brand" | "warning" | "good" | "neutral" | "info" | "danger";

/** One hue per tone, each with a `dark:` variant. */
export const TONE: Record<StatTone, { chip: string; value: string }> = {
  brand: { chip: "bg-accent text-primary", value: "" },
  warning: { chip: "bg-warning/10 text-warning", value: "text-warning" },
  good: { chip: "bg-success/10 text-success", value: "" },
  neutral: { chip: "bg-muted text-muted-foreground", value: "" },
  info: { chip: "bg-chart-3/10 text-chart-3", value: "text-chart-3" },
  danger: { chip: "bg-destructive/10 text-destructive", value: "text-destructive" },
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
  const shell = "flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 shadow-(--shadow-card) py-2";

  if (to) {
    return (
      <Link to={to} className={cn(shell, "transition-[background-color,scale] hover:bg-accent/50 duration-200 ease-out motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98]")}>
        {body}
      </Link>
    );
  }
  return <div className={shell}>{body}</div>;
}
