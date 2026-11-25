import { motion } from "motion/react";
import type { HTMLMotionProps } from "motion/react";

import { EASE_OUT } from "@/lib/motion-presets";
import { cn } from "@/lib/utils";

// Only the first rows of a load cascade; later ones (infinite scroll) just fade in.
const STAGGERED_ROWS = 15;
const STAGGER_SECONDS = 0.02;

// Colour transitions live on the cells, because motion owns the row element.
const ROW_CLASS =
  "border-b [&>td]:transition-[background-color,box-shadow] [&>td]:duration-150 [&:hover>td]:bg-muted/50 [&[data-state=selected]>td]:bg-primary/10";

// A primary edge on the first cell marks the row a click will open.
const CLICKABLE_ROW_CLASS = "cursor-pointer [&:hover>td:first-child]:shadow-[inset_2px_0_0_var(--primary)]";

interface MotionTableRowProps extends HTMLMotionProps<"tr"> {
  index: number;
  clickable: boolean;
}

/** A list table row that fades in on arrival and fades out on removal (inside AnimatePresence). */
export function MotionTableRow({ index, clickable, className, ...props }: MotionTableRowProps) {
  return (
    <motion.tr
      data-slot="table-row"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={{
        duration: 0.25,
        ease: EASE_OUT,
        delay: index < STAGGERED_ROWS ? index * STAGGER_SECONDS : 0,
      }}
      className={cn(ROW_CLASS, clickable && CLICKABLE_ROW_CLASS, className)}
      {...props}
    />
  );
}
