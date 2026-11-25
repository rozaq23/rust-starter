import { useCallback, useRef } from "react";

import { useCanvasLoop } from "@/modules/core/dashboard/use-canvas-loop";
import type { CanvasSetup } from "@/modules/core/dashboard/use-canvas-loop";
import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const STARS = 3200;
const ARMS = 3;
const MS_PER_RADIAN = 9000;
const GROW_MS = 2200;
// Below this width the galaxy would sit under the text, so it is not drawn.
const MIN_WIDTH = 768;

type Star = { dist: number; angle: number; size: number; warm: boolean; twinkle: number };

/** Template 10: a three-armed spiral galaxy of stars turning slowly beside the greeting. */
export function GalaxyTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const setup = useCallback<CanvasSetup>((ctx, { w, h }, colors) => {
    const cx = w * 0.7;
    const cy = h * 0.5;
    const radius = Math.min(w * 0.32, h * 0.62);
    const stars: Star[] = Array.from({ length: STARS }, (_, i) => {
      const dist = Math.random() ** 1.6;
      const spread = (Math.random() - 0.5) * (0.55 - dist * 0.3);
      return {
        dist,
        angle: (i % ARMS) * ((Math.PI * 2) / ARMS) + dist * 5.2 + spread,
        size: Math.random() * 1.5 + 0.3,
        warm: Math.random() < 1 - dist * 0.85,
        twinkle: Math.random() * 6,
      };
    });
    return (elapsed) => {
      ctx.clearRect(0, 0, w, h);
      if (w < MIN_WIDTH) return;
      const t = elapsed / MS_PER_RADIAN;
      const grow = 1 - (1 - Math.min(1, elapsed / GROW_MS)) ** 3;
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.45);
      core.addColorStop(0, "rgb(255 226 180 / 0.55)");
      core.addColorStop(0.4, "rgb(224 122 82 / 0.18)");
      core.addColorStop(1, "transparent");
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);
      for (const s of stars) {
        const a = s.angle + t * (1.4 - s.dist);
        const r = s.dist * radius * grow;
        ctx.globalAlpha = (0.35 + 0.65 * Math.abs(Math.sin(t * 40 + s.twinkle))) * (1 - s.dist * 0.4);
        ctx.fillStyle = s.warm ? colors.terra : colors.teal;
        ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.42, s.size, s.size);
      }
      ctx.globalAlpha = 1;
    };
  }, []);
  useCanvasLoop(canvasRef, setup);

  return (
    <div className="relative size-full">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <div className="absolute top-1/2 left-0 z-10 -translate-y-1/2 px-6 sm:left-[7vw] sm:px-0 md:max-w-[44%]">
        <p className="welcome-date welcome-in">{date}</p>
        <h1 className="welcome-greet welcome-in mt-3.5 text-[clamp(3rem,5.4vw,5.75rem)] [animation-delay:0.15s]">
          {greeting},
          <br />
          {firstName}.
        </h1>
        <p className="welcome-in mt-6 mb-2.5 max-w-lg text-lg leading-relaxed [animation-delay:0.9s]">“{quote.text}”</p>
        <p className="welcome-src welcome-in [animation-delay:1s]">{quote.source}</p>
      </div>
    </div>
  );
}
