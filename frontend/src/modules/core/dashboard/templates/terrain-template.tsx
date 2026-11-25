import { useCallback, useRef } from "react";

import { useCanvasLoop } from "@/modules/core/dashboard/use-canvas-loop";
import type { CanvasSetup } from "@/modules/core/dashboard/use-canvas-loop";
import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

// Columns past this distance from the middle keep the edge height instead of growing taller.
const EDGE_COLS = 23;
const COL_GAP = 64;
const ROWS = 34;
const MS_PER_ROW = 380;
const GROW_MS = 1800;
const PEAK_SCALE = 120;

/** Ridges from layered sines; taller toward the edges so the middle stays a valley. */
function ridge(x: number, z: number): number {
  return Math.sin(x * 0.32 + z * 0.21) * 0.9 + Math.sin(x * 0.13 - z * 0.37) * 1.3 + Math.cos(x * 0.51 + z * 0.11) * 0.5;
}

/** Where row r sits on screen and which ground it shows, t rows into the scroll. */
export function terrainRow(r: number, t: number): { screenZ: number; worldZ: number } {
  const screenZ = r - (t % 1);
  return { screenZ, worldZ: r + Math.floor(t) };
}

/** Template 4: a wireframe mountain range rolling toward the viewer under the greeting. */
export function TerrainTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const setup = useCallback<CanvasSetup>((ctx, { w, h }, colors) => {
    const horizon = h * 0.46;
    // The nearest row sits just below the canvas, so rows leave through the bottom edge.
    const ground = (h - horizon) * 1.1;
    // Enough columns that even the farthest row spans the full width.
    const half = Math.ceil(((w / 2) * (1 + ROWS * 0.32)) / COL_GAP) + 1;
    const cols = half * 2 + 1;
    // One column gap at the nearest depth, so a row never stops short of the edge.
    const margin = COL_GAP / (1 - 0.32);
    return (elapsed) => {
      ctx.clearRect(0, 0, w, h);
      const t = elapsed / MS_PER_ROW;
      const grow = Math.min(1, elapsed / GROW_MS);
      const point = (r: number, col: number): [number, number] => {
        const { screenZ, worldZ } = terrainRow(r, t);
        const depth = 1 + screenZ * 0.32;
        const x = col - half;
        const peak = Math.max(0, ridge(x, worldZ)) * (0.4 + (Math.min(Math.abs(x), EDGE_COLS) / (EDGE_COLS * 2)) * 2.6);
        return [w / 2 + (x * COL_GAP) / depth, horizon + ground / depth - (peak * PEAK_SCALE * grow) / depth];
      };
      // Points past the margin are skipped; null breaks the row path there.
      const rows: ([number, number] | null)[][] = [];
      for (let r = 0; r < ROWS; r++) {
        const depth = 1 + terrainRow(r, t).screenZ * 0.32;
        const row: ([number, number] | null)[] = [];
        for (let col = 0; col < cols; col++) {
          const px = w / 2 + ((col - half) * COL_GAP) / depth;
          row.push(px < -margin || px > w + margin ? null : point(r, col));
        }
        rows.push(row);
      }
      ctx.lineWidth = 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const fade = Math.max(0, 1 - terrainRow(r, t).screenZ / ROWS) ** 1.4;
        ctx.strokeStyle = r % 2 ? colors.teal : colors.terra;
        ctx.globalAlpha = fade * 0.75;
        ctx.beginPath();
        let penDown = false;
        for (const pt of rows[r]) {
          if (!pt) penDown = false;
          else if (penDown) ctx.lineTo(pt[0], pt[1]);
          else {
            ctx.moveTo(pt[0], pt[1]);
            penDown = true;
          }
        }
        ctx.stroke();
        if (r > 0) {
          ctx.globalAlpha = fade * 0.35;
          ctx.beginPath();
          for (let col = 0; col < cols; col++) {
            const far = rows[r][col];
            if (!far) continue;
            const near = rows[r - 1][col] ?? point(r - 1, col);
            ctx.moveTo(far[0], far[1]);
            ctx.lineTo(near[0], near[1]);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      const glow = ctx.createLinearGradient(0, horizon - 40, 0, horizon + 60);
      glow.addColorStop(0, "rgb(224 122 82 / 0)");
      glow.addColorStop(0.5, "rgb(224 122 82 / 0.18)");
      glow.addColorStop(1, "rgb(224 122 82 / 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, horizon - 40, w, 100);
    };
  }, []);
  useCanvasLoop(canvasRef, setup);

  return (
    <div className="relative size-full">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <div className="absolute inset-x-0 top-[6vh] z-10 px-6 text-center">
        <p className="welcome-date welcome-in">{date}</p>
        <h1 className="welcome-greet welcome-in mt-3 text-[clamp(2.6rem,5.2vw,5.6rem)] [text-shadow:0_0_40px_rgb(224_122_82/0.35)] [animation-delay:0.2s]">
          {greeting}, {firstName}.
        </h1>
        <p className="welcome-in mx-auto mt-5 max-w-3xl text-[17px] leading-relaxed opacity-85 [animation-delay:1s]">
          “{quote.text}” <span className="welcome-src">— {quote.source}</span>
        </p>
      </div>
    </div>
  );
}
