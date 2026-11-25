import * as React from "react";
import { Check, PlusCircle } from "lucide-react";
import type { RowData } from "@tanstack/react-table";

import type { AppColumn } from "./data-table-features";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from "@/components/ui/command";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";

interface DataTableFacetedFilterProps<TData extends RowData, TValue> {
    column?: AppColumn<TData, TValue>;
    title?: string;
    options: {
        label: string;
        value: string;
        icon?: React.ComponentType<{ className?: string }>;
        /** Tone classes (an enum tone map) that colour the option's label. */
        tone?: string;
        /** Server-side count; wins over the loaded-rows count. */
        count?: number;
    }[];
        /** Literal monospace instead of CSS `capitalize`, which mangles camelCase identifiers. */
    monospace?: boolean;
    /** Controlled server filters can reuse the same popover without a table column. */
    values?: string[];
    onValuesChange?: (values: string[]) => void;
    single?: boolean;
}

export function DataTableFacetedFilter<TData extends RowData, TValue>({
    column,
    title,
    options,
    monospace = false,
    values,
    onValuesChange,
    single = false,
}: DataTableFacetedFilterProps<TData, TValue>) {
    const facets = column?.getFacetedUniqueValues();
    const selectedValues = new Set(values ?? column?.getFilterValue() as string[]);
    const changeValues = (next: string[]) => {
        if (onValuesChange) onValuesChange(next);
        else column?.setFilterValue(next.length > 0 ? next : undefined);
    };

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 border-dashed">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    {title}
                    {selectedValues?.size > 0 && (
                        <>
                            <Separator orientation="vertical" className="mx-2 h-4" />
                            <Badge
                                variant="secondary"
                                className="rounded-sm px-1 font-normal lg:hidden"
                            >
                                {selectedValues.size}
                            </Badge>
                            <div className="hidden space-x-1 lg:flex items-center">
                                {selectedValues.size > 2 ? (
                                    <Badge
                                        variant="secondary"
                                        className="rounded-sm px-1 font-normal"
                                    >
                                        {selectedValues.size} dipilih
                                    </Badge>
                                ) : (
                                    options
                                        .filter((option) => selectedValues.has(option.value))
                                        .map((option) => (
                                            <Badge
                                                variant="secondary"
                                                key={option.value}
                                                className="rounded-sm px-1 font-normal"
                                            >
                                                {option.label}
                                            </Badge>
                                        ))
                                )}
                            </div>
                        </>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[200px] p-0" align="start">
                <Command>
                    <CommandInput placeholder={title} />
                    <CommandList>
                        <CommandEmpty>Tidak ditemukan.</CommandEmpty>
                        <CommandGroup>
                            {options.map((option) => {
                                const isSelected = selectedValues.has(option.value);
                                return (
                                    <CommandItem
                                        key={option.value}
                                        onSelect={() => {
                                            if (isSelected) {
                                                selectedValues.delete(option.value);
                                            } else {
                                                if (single) selectedValues.clear();
                                                selectedValues.add(option.value);
                                            }
                                            const filterValues = [...selectedValues];
                                            changeValues(filterValues);
                                        }}
                                    >
                                        <div
                                            className={cn(
                                                "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                                                isSelected
                                                    ? "bg-primary text-primary-foreground"
                                                    : "opacity-50 [&_svg]:invisible"
                                            )}
                                        >
                                            <Check className={cn("h-4 w-4")} />
                                        </div>
                                        {option.icon && (
                                            <option.icon className="mr-2 h-4 w-4 text-muted-foreground" />
                                        )}
                                        <span className={cn(monospace ? "font-mono text-xs normal-case" : option.tone ? "normal-case" : "capitalize", option.tone && "rounded-md px-1.5 py-0.5 font-medium", option.tone)}>
                                            {option.label}
                                        </span>
                                        {(option.count ?? facets?.get(option.value)) ? (
                                            <span className="ml-auto flex h-4 w-4 items-center justify-center font-mono text-xs">
                                                {option.count ?? facets?.get(option.value)}
                                            </span>
                                        ) : null}
                                    </CommandItem>
                                );
                            })}
                        </CommandGroup>
                        {selectedValues.size > 0 && (
                            <>
                                <CommandSeparator />
                                <CommandGroup>
                                    <CommandItem
                                        onSelect={() => changeValues([])}
                                        className="justify-center text-center"
                                    >
                                        Hapus filter
                                    </CommandItem>
                                </CommandGroup>
                            </>
                        )}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}
