import { useCallback, useRef } from "react";

import { useCanvasLoop } from "@/modules/core/dashboard/use-canvas-loop";
import type { CanvasSetup } from "@/modules/core/dashboard/use-canvas-loop";
import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const LINES = 18;
const MS_PER_UNIT = 1400;

/** Template 8: eighteen lines of light flowing like a signal along the bottom of the page. */
export function WavesTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const setup = useCallback<CanvasSetup>((ctx, { w, h }, colors) => {
    const palette = [colors.terra, colors.amber, colors.teal];
    return (elapsed) => {
      ctx.clearRect(0, 0, w, h);
      const t = elapsed / MS_PER_UNIT;
      ctx.lineWidth = 1.4;
      ctx.shadowBlur = 8;
      for (let k = 0; k < LINES; k++) {
        const base = h * 0.74 + (k - LINES / 2) * 4;
        const amp = 26 + k * 3.2;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const y =
            base +
            Math.sin(x * 0.0042 + t * (1 + k * 0.04) + k * 0.22) * amp * Math.sin(x * 0.0011 + t * 0.5) +
            Math.sin(x * 0.011 - t * 1.4 + k) * 6;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = palette[k % 3];
        ctx.shadowColor = palette[k % 3];
        ctx.globalAlpha = 0.18 + (k % 6) * 0.07;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    };
  }, []);
  useCanvasLoop(canvasRef, setup);

  return (
    <div className="relative size-full">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-hidden="true" />
      <div className="absolute top-[8vh] left-0 z-10 max-w-3xl px-6 sm:left-[6vw] sm:px-0">
        <p className="welcome-date welcome-in">{date}</p>
        <h1 className="welcome-greet welcome-in mt-3.5 text-[clamp(3rem,6vw,6.5rem)] [animation-delay:0.15s]">
          {greeting},
          <br />
          {firstName}.
        </h1>
        <p className="welcome-in mt-6 mb-2.5 text-[19px] leading-relaxed [animation-delay:0.9s]">“{quote.text}”</p>
        <p className="welcome-src welcome-in [animation-delay:1s]">{quote.source}</p>
      </div>
    </div>
  );
}
