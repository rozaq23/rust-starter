import { useEffect, useState } from "react";
import { clockAt } from "@/lib/clock";

import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/";
const DECODE_STEPS = 40;
const DECODE_STEP_MS = 40;

/** The greeting with its first `done` letters settled and the rest as random glyphs. */
function scramble(text: string, done: number): string {
  return [...text].map((ch, i) => (i < done || ch === " " ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join("");
}

/** HH.MM.SS on the configured time zone's clock. */
function clockTime(): string {
  const now = new Date();
  const { hours, minutes } = clockAt(now);
  // Seconds do not depend on the zone (every offered zone is a whole-hour offset).
  return `${hours}.${minutes}.${String(now.getSeconds()).padStart(2, "0")}`;
}

function prefersReducedMotion(): number {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? DECODE_STEPS : 0;
}

/** Template 6: the greeting decodes, a clock ticks, and the photo is scanned and locked on. */
export function HudTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const line = `${greeting}, ${firstName}.`;
  // Reduced motion skips the decode and shows the greeting at once.
  const [step, setStep] = useState(prefersReducedMotion);
  const [clock, setClock] = useState(clockTime);

  useEffect(() => {
    if (prefersReducedMotion() === DECODE_STEPS) return;
    const id = window.setInterval(() => setStep((s) => (s >= DECODE_STEPS ? s : s + 1)), DECODE_STEP_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setClock(clockTime()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const done = Math.floor((line.length * step) / DECODE_STEPS);

  return (
    <div className="grid size-full md:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col justify-center gap-5 px-6 py-[9vh] sm:px-[5vw]">
        <h1 className="welcome-greet min-h-[1.9em] text-[clamp(2.75rem,5vw,5.4rem)]" aria-label={line}>
          {step >= DECODE_STEPS ? line : scramble(line, done)}
        </h1>
        <dl className="flex flex-wrap gap-x-7 gap-y-2 text-[13px] text-muted-foreground">
          <div>
            <dt>Tanggal</dt>
            <dd className="text-[22px] font-bold tracking-tight text-[var(--welcome-teal)] tabular-nums">{date.split(", ")[1]}</dd>
          </div>
          <div>
            <dt>Jam</dt>
            <dd className="text-[22px] font-bold tracking-tight text-[var(--welcome-teal)] tabular-nums">{clock}</dd>
          </div>
          <div>
            <dt>Kategori</dt>
            <dd className="pt-1.5 text-[15px] font-bold text-[var(--welcome-teal)]">{quote.category}</dd>
          </div>
        </dl>
        <p className="welcome-in max-w-xl text-lg leading-relaxed [animation-delay:1.8s]">
          “{quote.text}” <span className="welcome-src">— {quote.source}</span>
        </p>
      </div>
      <div className="welcome-scope relative m-6 ml-0 hidden overflow-hidden rounded-[18px] md:block">
        <img src={quote.image} alt="" className="absolute inset-0 size-full object-cover brightness-80 contrast-110 saturate-70" />
        <div className="welcome-scan" />
        <div className="welcome-cross" />
        <span className="welcome-corner top-4 left-4 border-r-0 border-b-0" />
        <span className="welcome-corner top-4 right-4 border-b-0 border-l-0" />
        <span className="welcome-corner bottom-4 left-4 border-t-0 border-r-0" />
        <span className="welcome-corner right-4 bottom-4 border-t-0 border-l-0" />
      </div>
    </div>
  );
}
