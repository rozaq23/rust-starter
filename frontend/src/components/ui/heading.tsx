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
            <div className="flex min-w-0 flex-col gap-1.5">
                {/* `text-2xl` on phones: at the desktop size a document number wraps to three lines. */}
                <h2 className="min-w-0 break-words text-2xl leading-tight font-extrabold tracking-[-0.025em] md:text-[2rem]">
                    {title}
                </h2>
                {description && <p className="max-w-[68ch] min-w-0 text-sm text-muted-foreground">{description}</p>}
            </div>
        </div>
    );
}
