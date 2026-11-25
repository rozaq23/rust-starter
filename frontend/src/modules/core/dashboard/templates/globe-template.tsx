import { useCallback, useRef } from "react";

import { useCanvasLoop } from "@/modules/core/dashboard/use-canvas-loop";
import type { CanvasSetup } from "@/modules/core/dashboard/use-canvas-loop";
import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const POINTS = 1400;
const MS_PER_RADIAN = 5200;
const TILT = 0.35;
const GROW_MS = 900;
// Below this width the globe would sit under the text, so it is not drawn.
const MIN_WIDTH = 768;

/** Even points on a sphere (golden-angle spiral). */
const SPHERE = Array.from({ length: POINTS }, (_, i) => {
  const y = 1 - (i / (POINTS - 1)) * 2;
  const r = Math.sqrt(1 - y * y);
  const theta = i * 2.399963;
  return [Math.cos(theta) * r, y, Math.sin(theta) * r] as const;
});

/** Template 7: a globe of light points turning slowly beside the greeting. */
export function GlobeTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const setup = useCallback<CanvasSetup>((ctx, { w, h }, colors) => {
    const radius = Math.min(w, h) * 0.38;
    const cx = w * 0.7;
    const cy = h * 0.52;
    return (elapsed) => {
      ctx.clearRect(0, 0, w, h);
      if (w < MIN_WIDTH) return;
      const a = elapsed / MS_PER_RADIAN;
      const grow = 1 - (1 - Math.min(1, elapsed / GROW_MS)) ** 3;
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.5);
      halo.addColorStop(0, "rgb(79 209 197 / 0.10)");
      halo.addColorStop(1, "transparent");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      for (const [x, y, z] of SPHERE) {
        const rx = x * Math.cos(a) - z * Math.sin(a);
        const rz = x * Math.sin(a) + z * Math.cos(a);
        const ty = y * Math.cos(TILT) - rz * Math.sin(TILT);
        const tz = y * Math.sin(TILT) + rz * Math.cos(TILT);
        const near = (tz + 1.6) / 2.6;
        ctx.globalAlpha = 0.15 + near * 0.85;
        ctx.fillStyle = tz > 0.55 ? colors.terra : colors.teal;
        ctx.beginPath();
        ctx.arc(cx + rx * radius * grow, cy + ty * radius * grow, 0.6 + near * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
  }, []);
  useCanvasLoop(canvasRef, setup);

  return (
    <div className="relative size-full">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <div className="absolute top-1/2 left-0 z-10 -translate-y-1/2 px-6 sm:left-[6vw] sm:px-0 md:max-w-[46%]">
        <p className="welcome-date welcome-in">{date}</p>
        <h1 className="welcome-greet welcome-in mt-3.5 text-[clamp(2.9rem,5vw,5.5rem)] [animation-delay:0.15s]">
          {greeting},
          <br />
          {firstName}.
        </h1>
        <p className="welcome-in mt-6 mb-2.5 text-lg leading-relaxed [animation-delay:0.9s]">“{quote.text}”</p>
        <p className="welcome-src welcome-in [animation-delay:1s]">{quote.source}</p>
      </div>
    </div>
  );
}
