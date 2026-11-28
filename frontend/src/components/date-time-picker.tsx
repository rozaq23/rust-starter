import { useState } from "react";
import { CalendarIcon, Clock } from "lucide-react";
import { id as localeId } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

const THIS_YEAR = new Date().getFullYear();
/** Years the month/year dropdowns offer: far enough back for birthdays, ten years ahead. */
const RANGE_START = new Date(THIS_YEAR - 100, 0);
const RANGE_END = new Date(THIS_YEAR + 10, 11);

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, h) => pad(h));
const MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Date (shadcn Calendar in a Popover) plus a time Popover (hour and minute columns),
 * in place of the browser's own `datetime-local` picker. `value` is `yyyy-MM-ddTHH:mm`
 * in the browser's zone, or "" for none: the same string a `datetime-local` input holds.
 */
export function DateTimePicker({
  id,
  value,
  onChange,
  placeholder = "Pilih tanggal",
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [date = "", time = ""] = value ? value.split("T") : [];
  const selected = date ? new Date(`${date}T00:00`) : undefined;
  const [hour = "00", minute = "00"] = time ? time.split(":") : [];

  const pick = (day: Date | undefined) => {
    onChange(day ? `${ymd(day)}T${time || "00:00"}` : "");
    setOpen(false);
  };

  return (
    <div className="flex gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" className="min-w-0 flex-1 justify-between font-normal">
            {selected ? (
              <span className="truncate">
                {selected.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            ) : (
              <span className="truncate text-muted-foreground">{placeholder}</span>
            )}
            <CalendarIcon className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto overflow-hidden p-0" align="start">
          <Calendar
            mode="single"
            locale={localeId}
            captionLayout="dropdown"
            // DayPicker's dropdown stops at the end of this year by default; schedules need later dates.
            startMonth={RANGE_START}
            endMonth={RANGE_END}
            selected={selected}
            defaultMonth={selected}
            onSelect={pick}
          />
          {value && (
            <div className="border-t p-2">
              <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => pick(undefined)}>
                Kosongkan
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      <TimePicker
        hour={hour}
        minute={minute}
        disabled={!date}
        onChange={(h, m) => onChange(`${date}T${h}:${m}`)}
      />
    </div>
  );
}

/** `HH.mm` on a button; a Popover with an hour column and a minute column (5-minute steps). */
function TimePicker({
  hour,
  minute,
  disabled,
  onChange,
}: {
  hour: string;
  minute: string;
  disabled: boolean;
  onChange: (hour: string, minute: string) => void;
}) {
  const [open, setOpen] = useState(false);
  // An odd minute saved earlier stays pickable.
  const minutes = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled} aria-label="Jam" className="w-24 justify-between font-normal tabular-nums">
          {hour}.{minute}
          <Clock className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="flex w-auto divide-x p-0" align="end">
        <TimeColumn label="Jam" options={HOURS} value={hour} onPick={(h) => onChange(h, minute)} />
        <TimeColumn
          label="Menit"
          options={minutes}
          value={minute}
          onPick={(m) => {
            onChange(hour, m);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function TimeColumn({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: string[];
  value: string;
  onPick: (value: string) => void;
}) {
  return (
    <ScrollArea className="h-56">
      <div role="listbox" aria-label={label} className="grid gap-0.5 p-1.5">
        {options.map((option) => (
          <Button
            key={option}
            type="button"
            role="option"
            aria-selected={option === value}
            variant={option === value ? "default" : "ghost"}
            size="sm"
            className="w-12 tabular-nums"
            // The current value starts in view when the list opens.
            ref={option === value ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
            onClick={() => onPick(option)}
          >
            {option}
          </Button>
        ))}
      </div>
    </ScrollArea>
  );
}
