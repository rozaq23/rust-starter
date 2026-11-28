import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { EASE_OUT } from "@/lib/motion-presets";

/**
 * What to do with the selected rows or files: a bar floating at the bottom of the screen while
 * anything is selected, so the actions stay in reach however far the list scrolls. Esc (outside
 * a dialog) clears the selection.
 *
 * It sits in the page's scrolling `main`, centred on the content (not the sidebar); with
 * `contained` it floats over its nearest positioned parent instead, e.g. Media's file pane.
 */
export function SelectionBar({
  count,
  onClear,
  children,
  contained = false,
}: {
  count: number;
  onClear: () => void;
  /** The actions: ghost `Button`s, size `sm`, icon plus label. */
  children: React.ReactNode;
  contained?: boolean;
}) {
  useEffect(() => {
    if (count === 0) return;
    const onKey = (e: KeyboardEvent) => {
      // Esc in an open dialog or menu closes that, not the selection.
      if (e.key !== "Escape" || document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]')) return;
      onClear();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [count, onClear]);

  const bar = (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          key="selection-bar"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="pointer-events-none absolute inset-x-0 bottom-4 z-40 flex justify-center px-4"
        >
          <div
            role="toolbar"
            aria-label="Aksi untuk yang dipilih"
            className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-lg border bg-background p-1.5 shadow-(--shadow-card)"
          >
            <span className="px-2 text-sm font-medium tabular-nums">{count} dipilih</span>
            <Separator orientation="vertical" className="mx-1 h-5" />
            {children}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              title="Batal pilih (Esc)"
              aria-label="Batal pilih"
              onClick={onClear}
            >
              <X className="size-4" />
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
  if (contained) return bar;
  const main = document.querySelector('[data-slot="sidebar-inset"]');
  // A zero-height sticky strip at the end of `main` pins the bar to its visible bottom.
  const strip = <div className="pointer-events-none sticky bottom-0 z-40 h-0 shrink-0">{bar}</div>;
  return main ? createPortal(strip, main) : <div className="fixed inset-x-0 bottom-0 z-40 h-0">{bar}</div>;
}
