import { useCallback, useRef } from "react";

import { useCanvasLoop } from "@/modules/core/dashboard/use-canvas-loop";
import type { CanvasSetup } from "@/modules/core/dashboard/use-canvas-loop";
import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const AREA_PER_NODE = 6500;
const LINK = 150;
const POINTER_LINK = 190;
const FADE_IN_MS = 1200;
const FRAME_MS = 1000 / 60;

type Node = { x: number; y: number; vx: number; vy: number; r: number; hot: boolean };

/** Template 5: drifting points wired to their neighbours, and to the pointer as it moves. */
export function NetworkTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointer = useRef({ x: -999, y: -999 });

  const setup = useCallback<CanvasSetup>((ctx, { w, h }, colors) => {
    const nodes: Node[] = Array.from({ length: Math.round((w * h) / AREA_PER_NODE) }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      r: 1 + Math.random() * 1.8,
      hot: Math.random() < 0.18,
    }));
    let last = 0;
    return (elapsed) => {
      ctx.clearRect(0, 0, w, h);
      const born = Math.min(1, elapsed / FADE_IN_MS);
      // Steps scale with real time, so 144 Hz screens do not run faster than 60 Hz ones.
      const step = Math.min(4, (elapsed - last) / FRAME_MS);
      last = elapsed;
      for (const n of nodes) {
        n.x += n.vx * step;
        n.y += n.vy * step;
        if (n.x < 0 || n.x > w) n.vx *= -1;
        if (n.y < 0 || n.y > h) n.vy *= -1;
      }
      ctx.lineWidth = 1;
      const { x: px, y: py } = pointer.current;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < LINK) {
            ctx.globalAlpha = (1 - d / LINK) * 0.8 * born;
            ctx.strokeStyle = a.hot || b.hot ? colors.terra : colors.teal;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        const pd = Math.hypot(a.x - px, a.y - py);
        if (pd < POINTER_LINK) {
          ctx.globalAlpha = (1 - pd / POINTER_LINK) * 0.9;
          ctx.strokeStyle = colors.terra;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = born;
      for (const n of nodes) {
        ctx.fillStyle = n.hot ? colors.terra : colors.teal;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
  }, []);
  useCanvasLoop(canvasRef, setup);

  return (
    <div
      className="relative size-full"
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      }}
      onMouseLeave={() => {
        pointer.current = { x: -999, y: -999 };
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-center px-6 sm:px-[7vw]">
        <p className="welcome-date welcome-in">{date}</p>
        <h1 className="welcome-greet welcome-in mt-3.5 text-[clamp(3.25rem,7vw,7.75rem)] [animation-delay:0.15s]">
          {greeting},
          <br />
          {firstName}.
        </h1>
        <p className="welcome-glass welcome-in pointer-events-auto mt-8 max-w-2xl px-6 py-4 text-[17px] leading-relaxed [animation-delay:1s]">
          “{quote.text}” <span className="welcome-src">— {quote.source}</span>
        </p>
      </div>
    </div>
  );
}
