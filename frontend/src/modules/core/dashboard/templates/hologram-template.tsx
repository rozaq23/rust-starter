import { useRef } from "react";

import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const TILT_Y_DEG = 14;
const TILT_X_DEG = 10;

/** Template 1: a glass card with a turning iridescent edge that tilts toward the pointer. */
export function HologramTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const tiltAllowed = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function tilt(e: React.MouseEvent<HTMLDivElement>) {
    const card = cardRef.current;
    if (!card || !tiltAllowed) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `rotateY(${x * TILT_Y_DEG}deg) rotateX(${-y * TILT_X_DEG}deg)`;
  }

  return (
    <div
      className="grid size-full place-items-center px-4 [perspective:1400px]"
      onMouseMove={tilt}
      onMouseLeave={() => cardRef.current?.style.removeProperty("transform")}
    >
      <div ref={cardRef} className="welcome-holo grid w-full max-w-5xl md:grid-cols-[1.2fr_1fr]">
        <div className="welcome-holo-face rounded-[22px] p-8 sm:p-12 md:rounded-r-none">
          <p className="welcome-date">{date}</p>
          <h1 className="welcome-greet welcome-sheen mt-3.5 text-[clamp(2.75rem,4.6vw,4.9rem)]">
            {greeting},
            <br />
            {firstName}.
          </h1>
          <p className="mt-6 mb-3 text-[17px] leading-relaxed opacity-85">“{quote.text}”</p>
          <p className="welcome-src">{quote.source}</p>
        </div>
        <div className="welcome-scanlines relative hidden overflow-hidden rounded-r-[22px] md:block">
          <img src={quote.image} alt="" className="absolute inset-0 size-full object-cover saturate-90" />
        </div>
      </div>
    </div>
  );
}
