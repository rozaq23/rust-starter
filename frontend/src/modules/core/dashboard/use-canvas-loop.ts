import { useEffect } from "react";
import type { RefObject } from "react";

export type CanvasColors = { terra: string; amber: string; teal: string; fg: string };

export type CanvasSize = { w: number; h: number };

/** Builds a scene once and returns the per-frame painter, given ms since the scene started. */
export type CanvasSetup = (ctx: CanvasRenderingContext2D, size: CanvasSize, colors: CanvasColors) => (elapsedMs: number) => void;

// Under reduced motion the painter runs once, far enough in that every scene has finished growing.
const STILL_FRAME_MS = 60_000;

function readColors(canvas: HTMLCanvasElement): CanvasColors {
  const style = getComputedStyle(canvas.closest(".welcome-root") ?? canvas);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    terra: read("--welcome-terra", "#e07a52"),
    amber: read("--welcome-amber", "#f2b25c"),
    teal: read("--welcome-teal", "#4fd1c5"),
    fg: read("--foreground", "#eef1ea"),
  };
}

/** Runs a canvas scene in real time; stops on unmount and while the tab is hidden. */
export function useCanvasLoop(ref: RefObject<HTMLCanvasElement | null>, setup: CanvasSetup): void {
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Whole pixels: a fractional width breaks the row stride of getImageData sampling.
    const rect = canvas.getBoundingClientRect();
    const size = { w: Math.floor(rect.width), h: Math.floor(rect.height) };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size.w * dpr;
    canvas.height = size.h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const paint = setup(ctx, size, readColors(canvas));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(STILL_FRAME_MS);
      return;
    }

    let frame = 0;
    let start = 0;
    let pausedAt = 0;
    const tick = (now: number) => {
      start ||= now;
      paint(now - start);
      frame = requestAnimationFrame(tick);
    };
    // A hidden tab keeps its scene time frozen, so returning resumes where it left off.
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        pausedAt = performance.now();
      } else {
        if (pausedAt && start) start += performance.now() - pausedAt;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (!document.hidden) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref, setup]);
}
