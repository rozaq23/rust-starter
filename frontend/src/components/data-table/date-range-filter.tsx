import { useState } from "react";
import { CalendarRange } from "lucide-react";
import type { DateRange as PickedRange } from "react-day-picker";
import { id as localeId } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Whole days, both ends included, in the browser's zone. */
export type DateRange = { from: Date; to: Date };

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();

/** The last `n` days, today included. Pages with dates start on `lastDays(7)`. */
export function lastDays(n: number): DateRange {
  const today = startOfDay(new Date());
  return { from: addDays(today, 1 - n), to: today };
}

/**
 * The API's `from` (inclusive) and `to` (exclusive) instants for a range of whole days.
 * ponytail: days are cut in the browser's zone, not Pengaturan's time zone; pass that zone
 * here if the two differ for real users.
 */
export function rangeToQuery(range: DateRange): { from: string; to: string } {
  return { from: range.from.toISOString(), to: addDays(range.to, 1).toISOString() };
}

const PRESETS: { label: string; range: () => DateRange }[] = [
  { label: "Hari ini", range: () => lastDays(1) },
  { label: "7 hari terakhir", range: () => lastDays(7) },
  { label: "30 hari terakhir", range: () => lastDays(30) },
  {
    label: "Bulan ini",
    range: () => {
      const today = startOfDay(new Date());
      return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: today };
    },
  },
  { label: "90 hari terakhir", range: () => lastDays(90) },
];

const fmt = (d: Date) => d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

function labelOf(range: DateRange): string {
  const preset = PRESETS.find((p) => {
    const r = p.range();
    return sameDay(r.from, range.from) && sameDay(r.to, range.to);
  });
  if (preset) return preset.label;
  return sameDay(range.from, range.to) ? fmt(range.from) : `${fmt(range.from)} – ${fmt(range.to)}`;
}

/**
 * The date-range filter that leads a dated list's toolbar (AGENTS.md, "Tables"): quick
 * presets plus a two-month range calendar. Always holds a range, so the list stays bounded.
 */
export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const [open, setOpen] = useState(false);
  // The calendar's first click picks only `from`; the range applies once both ends are set.
  const [draft, setDraft] = useState<PickedRange | undefined>();

  const apply = (range: DateRange) => {
    onChange(range);
    setDraft(undefined);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setDraft(undefined);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-2 font-normal">
          <CalendarRange className="size-4 text-muted-foreground" />
          <span className="tabular-nums">{labelOf(value)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-auto flex-col p-0 sm:flex-row">
        <div className="flex flex-wrap gap-1 border-b p-2 sm:w-40 sm:flex-col sm:flex-nowrap sm:border-r sm:border-b-0">
          {PRESETS.map((preset) => {
            const active = labelOf(value) === preset.label;
            return (
              <Button
                key={preset.label}
                type="button"
                variant={active ? "secondary" : "ghost"}
                size="sm"
                // `h-auto`: a list row, so it keeps its own lettering in every Gaya.
                className={cn("h-auto justify-start py-1.5 font-normal", active && "font-medium")}
                onClick={() => apply(preset.range())}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
        <Calendar
          mode="range"
          locale={localeId}
          numberOfMonths={2}
          defaultMonth={addDays(value.to, -31)}
          disabled={{ after: startOfDay(new Date()) }}
          selected={draft ?? value}
          onSelect={(picked, day) => {
            // Start a fresh range on the first click instead of stretching the current one.
            const next = draft ? picked : { from: day, to: undefined };
            if (next?.from && next.to) apply({ from: startOfDay(next.from), to: startOfDay(next.to) });
            else setDraft(next);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
