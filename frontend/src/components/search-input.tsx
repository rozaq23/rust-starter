import { Search, X } from 'lucide-react'
import { useRef } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import type { ComponentProps } from 'react'

interface SearchInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'className' | 'ref'> {
  value: string
  onChange: (value: string) => void
  /** Sizes the wrapper, e.g. `w-[220px] lg:w-[300px]`. */
  className?: string
  /** Per-page look of the field itself (height, radius, background); padding for the icons stays. */
  inputClassName?: string
}

/** A search box with an in-field clear button; Escape clears it too. */
export function SearchInput({
  value,
  onChange,
  className,
  inputClassName,
  onKeyDown,
  placeholder,
  'aria-label': ariaLabel,
  ...inputProps
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const clear = () => {
    onChange('')
    inputRef.current?.focus()
  }

  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        {...inputProps}
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) clear()
          onKeyDown?.(event)
        }}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={cn('h-8 w-full', inputClassName, 'pr-8 pl-8')}
      />
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Hapus pencarian"
          title="Hapus pencarian"
          onClick={clear}
          className="absolute top-1/2 right-1 size-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </Button>
      ) : null}
    </div>
  )
}
