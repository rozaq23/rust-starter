import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { id as localeId } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Date (shadcn Calendar in a Popover) plus time, in place of the browser's own
 * `datetime-local` picker. `value` is `yyyy-MM-ddTHH:mm` in the browser's zone, or
 * "" for none, the same string a `datetime-local` input holds.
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
      <Input
        type="time"
        aria-label="Jam"
        value={time}
        disabled={!date}
        onChange={(e) => onChange(`${date}T${e.target.value || "00:00"}`)}
        className="w-24 appearance-none bg-background [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
      />
    </div>
  );
}
