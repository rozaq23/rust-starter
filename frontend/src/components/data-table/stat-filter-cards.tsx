import { TONE } from "@/components/stat-card";
import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react";
import type { StatTone } from "@/components/stat-card";

export interface StatFilterCard {
    /** "all" = kartu total (reset filter); lainnya = key filter cepat. */
    key: string;
    label: string;
    icon: LucideIcon;
    count: number;
    /** Default: all→brand, sisanya warning bila count>0 else good. */
    tone?: StatTone;
    /** Penjelasan singkat; muncul di tooltip, bukan sebagai baris kedua. */
    hint?: string;
}

/** Metric cards that double as quick filters: click to filter, click again to reset. */
export function StatFilterCards({
    cards,
    active,
    onSelect,
    className,
}: {
    cards: StatFilterCard[];
    active: string;
    onSelect: (key: string) => void;
      /** For a page that puts this row alongside other controls: bounds its own width. */
    className?: string;
}) {
    // Always a 4-up track below 5 cards: a 2-card row stretched each pill across half the screen.
    const lg = cards.length >= 5 ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" : "grid-cols-2 sm:grid-cols-4";
    return (
        <div className={cn("mb-3 grid gap-2", lg, className)}>
            {cards.map((c) => {
                const tone: StatTone = c.tone ?? (c.key === "all" ? "brand" : c.count > 0 ? "warning" : "good");
                const isActive = active === c.key;
                const tc = TONE[tone];
                const Icon = c.icon;
                return (
                    <button
                        key={c.key}
                        type="button"
                        title={c.hint ? `${c.label} — ${c.hint}` : c.label}
                        aria-label={c.label}
                        aria-pressed={isActive}
                        onClick={() => onSelect(isActive ? "all" : c.key)}
                        className={cn(
                            "flex items-center gap-2 rounded-lg border bg-card px-2.5 py-2 text-left transition-[background-color,scale] duration-200 ease-out hover:bg-accent/40 motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-0",
                            isActive ? "border-primary ring-1 ring-primary" : "border-border",
                        )}
                    >
                        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", tc.chip)}>
                            <Icon className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground leading-tight">{c.label}</span>
                        <span className={cn("shrink-0 text-base font-bold leading-none tabular-nums", tc.value)}>
                            {c.count.toLocaleString("id-ID")}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
