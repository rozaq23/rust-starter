import * as React from "react";
import { Slider as SliderPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

// radix-ui v1 bundles all primitives — Slider lives at radix-ui.Slider.*
const SliderRoot = SliderPrimitive.Root;
const SliderTrack = SliderPrimitive.Track;
const SliderRange = SliderPrimitive.Range;
const SliderThumb = SliderPrimitive.Thumb;

interface SliderProps extends React.ComponentPropsWithoutRef<typeof SliderRoot> {
    className?: string;
}

function Slider({ className, value, defaultValue, min = 0, max = 100, ...props }: SliderProps) {
    const _values = React.useMemo(
        () =>
            Array.isArray(value)
                ? value
                : Array.isArray(defaultValue)
                    ? defaultValue
                    : [min],
        [value, defaultValue, min],
    );

    return (
        <SliderRoot
            data-slot="slider"
            value={value}
            defaultValue={defaultValue}
            min={min}
            max={max}
            className={cn(
                "relative flex w-full touch-none select-none items-center py-1",
                "data-[disabled]:opacity-50",
                className,
            )}
            {...props}
        >
            <SliderTrack
                data-slot="slider-track"
                className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted"
            >
                <SliderRange
                    data-slot="slider-range"
                    className="absolute h-full bg-primary"
                />
            </SliderTrack>
            {_values.map((_, idx) => (
                <SliderThumb
                    key={idx}
                    data-slot="slider-thumb"
                    className="block size-4 rounded-full border-2 border-primary bg-background shadow-sm ring-offset-background transition-[color,background-color,border-color,scale] duration-200 ease-out motion-safe:hover:scale-125 motion-safe:active:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none"
                />
            ))}
        </SliderRoot>
    );
}

export { Slider };
