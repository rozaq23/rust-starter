import { TONE } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react";
import type { StatTone } from "@/components/stat-card";

export interface StatFilterCard {
    /** "all" = the total (resets the filter); others are quick-filter keys. */
    key: string;
    label: string;
    /** Kept for callers; the figure strip shows numbers, not icons. */
    icon: LucideIcon;
    count: number;
    /** Default: all→brand, others warning when count>0 else good. */
    tone?: StatTone;
    /** Short explanation, in the tooltip rather than a second line. */
    hint?: string;
}

/**
 * The page's figures as one strip of numbers that double as quick filters: click one to
 * filter the table below, click it again to reset. The active figure gets an ink rule.
 */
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
    return (
        <div
            className={cn(
                "mb-4 grid grid-cols-2 overflow-hidden rounded-lg border bg-card shadow-(--shadow-card) sm:flex sm:divide-x",
                className,
            )}
        >
            {cards.map((c) => {
                const tone: StatTone = c.tone ?? (c.key === "all" ? "brand" : c.count > 0 ? "warning" : "good");
                const isActive = active === c.key;
                return (
                    <Button
                        key={c.key}
                        variant="ghost"
                        type="button"
                        title={c.hint ? `${c.label}: ${c.hint}` : c.label}
                        aria-pressed={isActive}
                        onClick={() => onSelect(isActive ? "all" : c.key)}
                        className={cn(
                            "relative h-auto min-w-0 flex-1 flex-col items-start gap-0.5 rounded-none px-4 py-3 text-left font-normal",
                            "border-b sm:border-b-0 hover:bg-accent/60",
                            "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0 after:transition-opacity",
                            isActive && "bg-accent/50 after:opacity-100",
                        )}
                    >
                        <span
                            className={cn(
                                "text-2xl leading-none font-extrabold tracking-tight tabular-nums",
                                isActive ? "text-primary" : TONE[tone].value,
                            )}
                        >
                            {c.count.toLocaleString("id-ID")}
                        </span>
                        <span className="w-full truncate text-xs text-muted-foreground">{c.label}</span>
                    </Button>
                );
            })}
        </div>
    );
}
