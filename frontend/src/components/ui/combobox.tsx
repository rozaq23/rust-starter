import * as React from "react"
import { Check, ChevronsUpDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type ComboboxOption = {
  value: string
  label: string
  /** Options with the same group sit under one heading, in the order they first appear. */
  group?: string
}

type ComboboxProps = {
  options: ComboboxOption[]
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  id?: string
  size?: "sm" | "default"
  className?: string
  "aria-label"?: string
  "aria-invalid"?: boolean
}

/** A select with a search box (shadcn's Popover + Command pattern), for long option lists. */
function Combobox({
  options,
  value,
  onValueChange,
  placeholder = "Pilih…",
  searchPlaceholder = "Cari…",
  emptyText = "Tidak ada yang cocok.",
  disabled,
  id,
  size = "default",
  className,
  ...aria
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const selected = options.find((o) => o.value === value)
  const groups = React.useMemo(() => {
    const map = new Map<string, ComboboxOption[]>()
    for (const option of options) {
      const key = option.group ?? ""
      map.set(key, [...(map.get(key) ?? []), option])
    }
    return [...map]
  }, [options])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          // Not "button": a select keeps its lettering in every Gaya (see styles.css).
          data-slot="combobox-trigger"
          className={cn(
            "justify-between gap-2 px-3 font-normal aria-invalid:border-destructive",
            size === "sm" ? "h-8" : "h-9",
            className
          )}
          {...aria}
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected?.label ?? placeholder}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto min-w-(--radix-popover-trigger-width) max-w-[min(28rem,90vw)] p-0">
        {/* Plain substring match on the label (and group): cmdk's fuzzy default lets "sandi" match
            any label holding those letters in order. */}
        <Command
          filter={(_value, search, keywords) =>
            (keywords ?? []).join(" ").toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0
          }
        >
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList className="max-h-72">
            <CommandEmpty>{emptyText}</CommandEmpty>
            {groups.map(([group, items]) => (
              <CommandGroup key={group} heading={group || undefined}>
                {items.map((option) => (
                  <CommandItem
                    key={option.value}
                    // cmdk matches on value and keywords: the label is what people type.
                    value={option.value}
                    keywords={[option.label, group]}
                    onSelect={() => {
                      onValueChange(option.value)
                      setOpen(false)
                    }}
                  >
                    <span className="truncate">{option.label}</span>
                    <Check className={cn("ml-auto size-4", option.value === value ? "opacity-100" : "opacity-0")} />
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/** Past this many options a select gets a search box. */
const SEARCH_FROM = 8

/**
 * The select to reach for: a plain shadcn `Select` for a short list, a searchable
 * `Combobox` once it has more than {@link SEARCH_FROM} options (AGENTS.md).
 */
function OptionSelect(props: ComboboxProps) {
  if (props.options.length > SEARCH_FROM) return <Combobox {...props} />
  const { options, value, onValueChange, placeholder, disabled, id, size, className, searchPlaceholder: _s, emptyText: _e, ...aria } = props
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger id={id} size={size} className={className} {...aria}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export { Combobox, OptionSelect, SEARCH_FROM }
