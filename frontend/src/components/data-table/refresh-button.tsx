import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface RefreshButtonProps {
  /** Refetches everything the page shows — the table AND the stat cards above it, not just one. */
  onRefresh: () => void;
  /** True while any of those refetches is in flight; spins the icon and blocks a second click. */
  isRefreshing?: boolean;
  className?: string;
  /** Optional: force the text label on a page that genuinely wants it. */
  showLabel?: boolean;
}

/** The reload-data button. */
export function RefreshButton({
  onRefresh,
  isRefreshing = false,
  className,
  showLabel = false,
}: RefreshButtonProps) {
  const button = (
    <Button
      type="button"
      variant="outline"
      size={showLabel ? "sm" : "icon"}
      className={cn("h-8", !showLabel && "w-8 shrink-0", className)}
      onClick={onRefresh}
      disabled={isRefreshing}
      aria-label={isRefreshing ? "Memuat ulang data…" : "Muat ulang data"}
    >
      <RefreshCw
        className={cn("h-3.5 w-3.5", showLabel && "mr-1.5", isRefreshing && "animate-spin")}
      />
      {showLabel && (isRefreshing ? "Memuat…" : "Muat Ulang")}
    </Button>
  );

  if (showLabel) {
    return button;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="top">
        <p className="text-xs">{isRefreshing ? "Sedang memuat ulang…" : "Muat ulang"}</p>
      </TooltipContent>
    </Tooltip>
  );
}
