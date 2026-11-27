import { Check } from "lucide-react";
import { useTheme } from "next-themes";

import { STYLES, THEMES } from "@/components/themes/theme.config";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { SettingOption } from "@/bindings/SettingOption";

/** The colour theme and style as currently drafted. */
export type Look = { theme: string; style: string };

/** The palette strip under each preview: rail, brand, accent, then the status inks. */
const STRIPE = ["bg-rail", "bg-primary", "bg-accent", "bg-success", "bg-warning", "bg-destructive"];

/**
 * Theme or style presets as a gallery. Each card renders a miniature of this app with
 * that option and the other axis as drafted (a style card in the drafted colours, a
 * colour card in the drafted style), in the viewer's light or dark mode.
 */
export function ThemeGallery({
  axis,
  look,
  options,
  value,
  disabled,
  onChange,
}: {
  axis: "theme" | "style";
  look: Look;
  options: SettingOption[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { resolvedTheme } = useTheme();
  const mode = resolvedTheme === "dark" ? "dark" : undefined;
  const catalog = axis === "style" ? STYLES : THEMES;

  return (
    <div
      role="radiogroup"
      aria-label={axis === "style" ? "Gaya" : "Tema"}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
    >
      {options.map((option) => {
        const selected = option.value === value;
        const description = catalog.find((t) => t.value === option.value)?.description;
        const preview = { ...look, [axis]: option.value };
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
            <div
              data-theme={preview.theme}
              data-style={preview.style}
              className={cn("bg-background font-sans text-foreground", mode)}
              aria-hidden
            >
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

/**
 * A users page in miniature: rail, title with its action, figure strip, table with
 * stamps. Built from the same tokens as the app (radius, border width, card shadow,
 * font, button lettering), so a style shows its shape here as well as its colours.
 */
function MiniApp() {
  return (
    <div className="flex h-36">
      <div className="flex w-6 shrink-0 flex-col items-center gap-1.5 bg-rail pt-2">
        <span className="size-3 rounded-sm bg-rail-active" />
        <span className="size-2 rounded-sm bg-rail-foreground/50" />
        <span className="size-2 rounded-sm bg-rail-foreground/50" />
      </div>
      <div className="w-12 shrink-0 space-y-1.5 border-r bg-sidebar p-1.5">
        <span className="block h-1.5 w-8 rounded-full bg-foreground/70" />
        <span className="block h-2.5 rounded-sm bg-sidebar-accent" />
        <span className="block h-1.5 w-7 rounded-full bg-muted-foreground/40" />
        <span className="block h-1.5 w-6 rounded-full bg-muted-foreground/40" />
      </div>
      <div className="grid min-w-0 flex-1 content-start gap-2 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] leading-none font-bold">Pengguna</span>
          <span className="rounded-sm bg-primary px-1.5 py-1 text-[8px] leading-none font-semibold text-primary-foreground shadow-xs [text-transform:var(--button-case)] tracking-(--button-tracking)">
            Tambah
          </span>
        </div>
        <div className="grid grid-cols-3 divide-x overflow-hidden rounded-sm border bg-card shadow-(--shadow-card)">
          {["12", "9", "3"].map((figure, i) => (
            <div key={i} className="space-y-0.5 p-1">
              <span className={cn("block text-[10px] leading-none font-bold", i === 0 && "text-primary")}>{figure}</span>
              <span className="block h-1 w-6 rounded-full bg-muted-foreground/40" />
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-sm border bg-card shadow-(--shadow-card)">
          <div className="h-2 bg-muted" />
          {["border-success/50 bg-success/15", "border-success/50 bg-success/15", "border-warning/50 bg-warning/15"].map((stamp, i) => (
            <div key={i} className="flex items-center gap-1.5 border-t px-1.5 py-1">
              <span className="h-1.5 w-8 rounded-full bg-foreground/60" />
              <span className="h-1.5 w-5 rounded-full bg-muted-foreground/30" />
              <span className={cn("ml-auto h-2 w-4 rounded-(--radius-pill) border", stamp)} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
