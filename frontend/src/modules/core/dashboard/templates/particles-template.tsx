import { useCallback, useRef } from "react";

import { useCanvasLoop } from "@/modules/core/dashboard/use-canvas-loop";
import type { CanvasSetup } from "@/modules/core/dashboard/use-canvas-loop";
import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const SPRING = 0.045;
const DAMPING = 0.82;
const REPEL_RADIUS = 80;
const FRAME_MS = 1000 / 60;

type Dot = { x: number; y: number; vx: number; vy: number; tx: number; ty: number; tone: number };

/** Template 2: thousands of dots fly in and spell the greeting; the pointer pushes them aside. */
export function ParticlesTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointer = useRef({ x: -999, y: -999 });

  const setup = useCallback<CanvasSetup>(
    (ctx, { w, h }, colors) => {
      const size = Math.min(w / 9.5, 120);
      const gap = Math.max(4, Math.round(size / 22));
      let dots: Dot[] = [];
      // Without motion the heading shows the greeting as text, so the canvas stays empty.
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
      // Sample the text only once the font is in, or the dots spell the fallback face.
      void document.fonts.ready.then(() => {
        const off = document.createElement("canvas");
        off.width = w;
        off.height = h;
        const o = off.getContext("2d");
        if (!o) return;
        o.fillStyle = "#fff";
        o.textAlign = "center";
        o.textBaseline = "middle";
        o.font = `800 ${size}px "Plus Jakarta Sans Variable", sans-serif`;
        o.fillText(`${greeting},`, w / 2, h * 0.36);
        o.fillText(`${firstName}.`, w / 2, h * 0.36 + size * 0.98);
        const data = o.getImageData(0, 0, w, h).data;
        const next: Dot[] = [];
        for (let y = 0; y < h; y += gap) {
          for (let x = 0; x < w; x += gap) {
            if (data[(y * w + x) * 4 + 3] > 128) {
              next.push({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, tx: x, ty: y, tone: Math.random() });
            }
          }
        }
        dots = next;
      });

      let last = 0;
      let carry = 0;
      return (elapsed) => {
        ctx.clearRect(0, 0, w, h);
        // The spring runs in 60 Hz sub-steps, so the fly-in takes the same time at any refresh rate.
        carry = Math.min(carry + elapsed - last, FRAME_MS * 8);
        last = elapsed;
        const steps = Math.floor(carry / FRAME_MS);
        carry -= steps * FRAME_MS;
        const { x: px, y: py } = pointer.current;
        for (const d of dots) {
          const dx = d.x - px;
          const dy = d.y - py;
          const dist = Math.hypot(dx, dy);
          if (dist < REPEL_RADIUS) {
            const push = ((REPEL_RADIUS - dist) / REPEL_RADIUS) * 6;
            d.vx += (dx / (dist + 1)) * push;
            d.vy += (dy / (dist + 1)) * push;
          }
          for (let i = 0; i < steps; i++) {
            d.vx = (d.vx + (d.tx - d.x) * SPRING) * DAMPING;
            d.vy = (d.vy + (d.ty - d.y) * SPRING) * DAMPING;
            d.x += d.vx;
            d.y += d.vy;
          }
          ctx.fillStyle = d.tone < 0.12 ? colors.terra : d.tone < 0.2 ? colors.teal : colors.fg;
          ctx.fillRect(d.x, d.y, gap * 0.62, gap * 0.62);
        }
      };
    },
    [greeting, firstName],
  );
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
      {/* The canvas spells it with motion; without motion this heading is shown instead. */}
      <h1 className="welcome-greet sr-only text-center text-[clamp(2.75rem,8vw,7rem)] motion-reduce:not-sr-only motion-reduce:absolute motion-reduce:inset-x-0 motion-reduce:top-[24%] motion-reduce:px-6">
        {greeting}, {firstName}.
      </h1>
      <p className="welcome-date absolute inset-x-0 top-[5vh] text-center [animation:welcome-fade_1s_1.8s_both]">{date}</p>
      <div className="absolute inset-x-0 bottom-[9vh] px-6 text-center">
        <p className="mx-auto mb-2.5 max-w-3xl text-[19px] leading-relaxed [animation:welcome-rise_1s_2.2s_both]">“{quote.text}”</p>
        <p className="welcome-src [animation:welcome-fade_1s_2.5s_both]">{quote.source}</p>
      </div>
    </div>
  );
}
