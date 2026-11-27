import { Check } from "lucide-react";
import { useTheme } from "next-themes";

import { THEMES } from "@/components/themes/theme.config";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { SettingOption } from "@/bindings/SettingOption";

/** The palette strip under each preview: rail, brand, accent, then the status inks. */
const STRIPE = ["bg-rail", "bg-primary", "bg-accent", "bg-success", "bg-warning", "bg-destructive"];

/**
 * Theme presets as a gallery: each card renders a miniature of this app in that
 * preset's own tokens (in the viewer's light or dark mode), with its palette below.
 */
export function ThemeGallery({
  options,
  value,
  disabled,
  onChange,
}: {
  options: SettingOption[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { resolvedTheme } = useTheme();
  const mode = resolvedTheme === "dark" ? "dark" : undefined;

  return (
    <div role="radiogroup" aria-label="Tema" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {options.map((option) => {
        const selected = option.value === value;
        const description = THEMES.find((t) => t.value === option.value)?.description;
        return (
          <Button
            key={option.value}
            type="button"
            variant="outline"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-auto flex-col items-stretch gap-0 overflow-hidden rounded-lg bg-card p-0 text-left font-normal whitespace-normal hover:bg-card",
              "disabled:opacity-100",
              selected ? "border-primary ring-2 ring-primary/40" : "hover:border-foreground/30",
            )}
          >
            <div data-theme={option.value} className={cn("text-foreground", mode)} aria-hidden>
              <MiniApp />
              <div className="flex h-1.5">
                {STRIPE.map((swatch) => (
                  <span key={swatch} className={cn("flex-1", swatch)} />
                ))}
              </div>
            </div>
            <div className="flex items-start gap-2 px-3.5 py-3">
              <div className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-sm font-bold">{option.label}</span>
                {description && <span className="text-xs text-muted-foreground">{description}</span>}
              </div>
              {selected && (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" />
                </span>
              )}
            </div>
          </Button>
        );
      })}
    </div>
  );
}

/** A users page in miniature: rail, title with its action, figure strip, table with stamps. */
function MiniApp() {
  return (
    <div className="flex h-32 bg-background">
      <div className="flex w-6 shrink-0 flex-col items-center gap-1.5 bg-rail pt-2">
        <span className="size-3 rounded-[3px] bg-rail-active" />
        <span className="size-2 rounded-[2px] bg-rail-foreground/50" />
        <span className="size-2 rounded-[2px] bg-rail-foreground/50" />
      </div>
      <div className="w-12 shrink-0 space-y-1.5 border-r bg-sidebar p-1.5">
        <span className="block h-1.5 w-8 rounded-full bg-foreground/70" />
        <span className="block h-2.5 rounded-[3px] bg-sidebar-accent" />
        <span className="block h-1.5 w-7 rounded-full bg-muted-foreground/40" />
        <span className="block h-1.5 w-6 rounded-full bg-muted-foreground/40" />
      </div>
      <div className="grid min-w-0 flex-1 content-start gap-2 p-2.5">
        <div className="flex items-center justify-between">
          <span className="h-2.5 w-14 rounded-sm bg-foreground" />
          <span className="h-3.5 w-9 rounded-[3px] bg-primary" />
        </div>
        <div className="grid grid-cols-3 divide-x overflow-hidden rounded-[3px] border bg-card">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-0.5 p-1">
              <span className={cn("block h-2 w-3.5 rounded-[2px]", i === 0 ? "bg-primary" : "bg-foreground/70")} />
              <span className="block h-1 w-6 rounded-full bg-muted-foreground/40" />
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-[3px] border bg-card">
          <div className="h-2 bg-muted" />
          {["border-success/50 bg-success/15", "border-success/50 bg-success/15", "border-warning/50 bg-warning/15"].map((stamp, i) => (
            <div key={i} className="flex items-center gap-1.5 border-t px-1.5 py-1">
              <span className="h-1.5 w-8 rounded-full bg-foreground/60" />
              <span className="h-1.5 w-5 rounded-full bg-muted-foreground/30" />
              <span className={cn("ml-auto h-2 w-4 rounded-[2px] border", stamp)} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
