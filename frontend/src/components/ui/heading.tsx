import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { MouseEvent } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface HeadingProps extends React.HTMLAttributes<HTMLDivElement> {
    title: string;
    description?: string;
    /** Parent route for the round back button; a detail page passes it, a list page does not. */
    backTo?: string;
    backTitle?: string;
    /** Callback for back action, or true to use window.history.back() */
    onBack?: (() => void) | boolean;
}

export function Heading({ title, description, backTo, backTitle, onBack, className, ...props }: HeadingProps) {
    const backLabel = backTitle ?? "Kembali";
    return (
        <div className={cn("flex min-w-0 items-start gap-3", className)} {...props}>
            {backTo ? (
                // Pintar: Prioritaskan window.history.back() jika ada riwayat. Jika tidak ada (bookmark/refresh), fallback gunakan link backTo.
                <Button asChild variant="ghost" size="icon" className="size-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted" title={backLabel}>
                    <Link to={backTo} onClick={(e: MouseEvent<HTMLAnchorElement>) => {
                        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        if (window.history.length > 1 && window.history.state) {
                            e.preventDefault();
                            window.history.back();
                        }
                    }}>
                        <ArrowLeft className="size-4" />
                        <span className="sr-only">{backLabel}</span>
                    </Link>
                </Button>
            ) : onBack ? (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
                    title={backLabel}
                    aria-label={backLabel}
                    onClick={() => {
                        if (typeof onBack === "function") {
                            onBack();
                        } else {
                            window.history.back();
                        }
                    }}
                >
                    <ArrowLeft className="size-4" />
                    <span className="sr-only">{backLabel}</span>
                </Button>
            ) : null}
            <div className="flex min-w-0 flex-col gap-1">
                <div className="flex min-w-0 items-center gap-2.5">
                    <span className="h-7 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-primary to-primary/30" />
                    {/* `text-xl` on phones: at `text-3xl` a document number wraps to three lines. */}
                    <h2 className="min-w-0 break-words text-xl font-bold tracking-tight md:text-3xl">{title}</h2>
                </div>
                {description && (
                    <p className="min-w-0 pl-4 text-sm text-muted-foreground">{description}</p>
                )}
            </div>
        </div>
    );
}
