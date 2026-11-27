import { HelpCircle } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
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
        <Button type="button" variant="ghost" size="icon-xs" className="size-5 text-muted-foreground" aria-label={label}>
          <HelpCircle className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">{hint}</TooltipContent>
    </Tooltip>
  );
}
