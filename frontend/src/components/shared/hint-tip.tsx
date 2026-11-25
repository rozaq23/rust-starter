import { HelpCircle } from "lucide-react";
import { useState } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** A "?" explanation that also opens on tap, since a touch screen has no hover. */
export function HintTip({ hint, label = "Penjelasan" }: { hint: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      {/* Radix closes on press; prevented, so a tap opens and a tap elsewhere closes. */}
      <TooltipTrigger
        asChild
        onPointerDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        <button type="button" className="shrink-0 rounded-sm text-muted-foreground transition-[color,scale] duration-200 ease-out motion-safe:hover:scale-110 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" aria-label={label}>
          <HelpCircle className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">{hint}</TooltipContent>
    </Tooltip>
  );
}
