import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
    icon: LucideIcon;
    title: string;
    description: string;
    /** The page's create/upload button, repeated here so the first item is one click away. */
    action?: ReactNode;
    className?: string;
}

/**
 * A page (or section) with nothing in it yet. It grows to fill the free space down to
 * the footer (`flex-1`, so the parent must be a flex column), never past it.
 */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
    return (
        <div
            className={cn(
                "flex min-h-72 flex-1 flex-col items-center justify-center gap-5 rounded-lg border border-dashed bg-card px-6 py-8 text-center shadow-(--shadow-card)",
                className,
            )}
        >
            <EmptyIllustration icon={Icon} />
            <div className="grid max-w-[48ch] gap-1.5">
                <h3 className="text-lg font-bold text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
            </div>
            {action}
        </div>
    );
}

/** An open, empty tray with the page's icon above it, in theme tokens. Sized by the screen's height so the card fits above the footer. */
function EmptyIllustration({ icon: Icon }: { icon: LucideIcon }) {
    return (
        <div className="relative w-[clamp(7rem,28svh,16rem)] max-w-full" aria-hidden>
            <svg viewBox="0 0 224 150" className="w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {/* floor shadow */}
                <ellipse cx="112" cy="132" rx="84" ry="10" className="fill-muted" />
                {/* back wall of the tray */}
                <path d="M52 86 L82 62 H142 L172 86" className="fill-accent stroke-muted-foreground/45" strokeWidth="2" />
                {/* tray body */}
                <path d="M44 86 H180 V120 a8 8 0 0 1 -8 8 H52 a8 8 0 0 1 -8 -8 Z" className="fill-card stroke-muted-foreground/45" strokeWidth="2" />
                {/* the dip where things would sit */}
                <path d="M44 86 H84 a6 6 0 0 1 6 6 v2 a6 6 0 0 0 6 6 h32 a6 6 0 0 0 6 -6 v-2 a6 6 0 0 1 6 -6 H180" className="stroke-muted-foreground/45" strokeWidth="2" />
                {/* sparkles */}
                <path d="M30 40 v10 M25 45 h10" className="stroke-primary/50" strokeWidth="2" />
                <path d="M192 26 v8 M188 30 h8" className="stroke-primary/40" strokeWidth="2" />
                <circle cx="186" cy="62" r="3" className="fill-primary/30" />
                <circle cx="40" cy="70" r="2.5" className="fill-muted-foreground/30" />
                {/* dashed path the missing item would drop along */}
                <path d="M112 56 V74" className="stroke-primary/40" strokeWidth="2" strokeDasharray="3 5" />
            </svg>
            <span className="absolute top-0 left-1/2 flex size-14 -translate-x-1/2 items-center justify-center rounded-2xl border bg-card text-primary shadow-md">
                <Icon className="size-6" />
            </span>
        </div>
    );
}
