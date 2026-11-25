import { useEffect } from "react";
import type { RefObject } from "react";

/** The list table head: primary, opaque and above the rows it slides over when stuck. */
export const TABLE_HEAD_CLASS = [
  "relative z-[5] bg-[color-mix(in_oklab,var(--primary)_14%,var(--background))]",
  "[&_tr]:border-b-2 [&_tr]:border-primary/40 [&_tr]:hover:bg-transparent",
  "[&_th]:h-11 [&_th]:text-xs [&_th]:font-semibold [&_th]:text-primary",
  "[&_button:hover]:bg-primary/15 [&_button:hover]:text-primary [&_[role=checkbox]]:border-primary/60",
  "transition-shadow duration-200 data-[stuck=true]:shadow-[0_8px_16px_-8px_rgb(0_0_0/0.45)]",
].join(" ");

/** How far the head must slide down to sit under the app header, kept inside its own table. */
export function headShift(anchorBottom: number, tableTop: number, tableHeight: number, headHeight: number): number {
  return Math.max(0, Math.min(anchorBottom - tableTop, tableHeight - headHeight));
}

/** Inline head style: native sticky when the table fits, a JS shift (no leftover top) when wider. */
export function headStyle(wide: boolean, shift: number, stickyTop: number): { position: string; top: string; transform: string } {
  if (!wide) return { position: "sticky", top: `${stickyTop}px`, transform: "" };
  return { position: "", top: "", transform: shift > 0 ? `translateY(${shift}px)` : "" };
}

/** Inside a dialog the table scrolls with the dialog's own body, not with the page. */
function dialogScroller(table: HTMLTableElement): HTMLElement | null {
  if (!table.closest('[role="dialog"]')) return null;
  for (let el = table.parentElement; el; el = el.parentElement) {
    if (/auto|scroll/u.test(getComputedStyle(el).overflowY)) return el;
    if (el.getAttribute("role") === "dialog") return el;
  }
  return null;
}

/** Horizontal scrollers between the table and its scroll root; each one breaks CSS sticky. */
function horizontalScrollers(table: HTMLTableElement, root: HTMLElement | null): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let el = table.parentElement; el && el !== root && el.dataset.slot !== "sidebar-inset"; el = el.parentElement) {
    if (getComputedStyle(el).overflowX === "auto") found.push(el);
  }
  return found;
}

/** Pins a table's head under the app header while the PAGE scrolls, not the table. */
export function useStickyTableHead(tableRef: RefObject<HTMLTableElement | null>) {
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const inDialog = dialogScroller(table);
    const scrollers = horizontalScrollers(table, inDialog);
    let frame = 0;
    const update = () => {
      frame = 0;
      const head = table.tHead;
      if (!head) return;
      const header = document.querySelector("[data-app-header]");
      // A dialog body pins its head to its own top edge; the page pins it under the app header.
      const anchor = inDialog ? inDialog.getBoundingClientRect().top : (header?.getBoundingClientRect().bottom ?? 0);
      const rect = table.getBoundingClientRect();
      const box = scrollers[0] ?? table.parentElement;
      const wide = !!box && table.offsetWidth > box.clientWidth + 1;
      // Native sticky moves with the compositor; the JS shift lags while the main thread is busy.
      for (const el of scrollers) el.style.overflowX = wide ? "" : "clip";
      const shift = wide ? headShift(anchor, rect.top, rect.height, head.offsetHeight) : 0;
      const scrollerTop = inDialog ? anchor : (header?.parentElement?.getBoundingClientRect().top ?? 0);
      Object.assign(head.style, headStyle(wide, shift, anchor - scrollerTop));
      head.dataset.stuck = rect.top < anchor && rect.bottom > anchor + head.offsetHeight ? "true" : "false";
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // Rows arriving on scroll change the table's height, so watch it as well as the page.
    const resize = new ResizeObserver(schedule);
    resize.observe(table);
    // Capture catches the scroll of the app's inner scroller, which never bubbles to window.
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      for (const el of scrollers) el.style.overflowX = "";
    };
  }, [tableRef]);
}
