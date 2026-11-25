import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

const RINGS = 14;
const CYCLE_S = 5;

/** Template 9: rings of light swell out from behind a glass card, like a tunnel. */
export function PortalTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  return (
    <div className="relative grid size-full place-items-center px-4">
      <div className="absolute inset-0 grid place-items-center" aria-hidden="true">
        {Array.from({ length: RINGS }, (_, i) => (
          <i
            key={i}
            className={i % 2 ? "welcome-warp welcome-warp-teal" : "welcome-warp"}
            style={{ animationDelay: `${((i * CYCLE_S) / RINGS).toFixed(2)}s` }}
          />
        ))}
      </div>
      <div className="welcome-glass welcome-in relative max-w-3xl px-6 py-8 text-center [animation-delay:0.8s] sm:px-11">
        <p className="welcome-date">{date}</p>
        <h1 className="welcome-greet welcome-sheen mt-3 text-[clamp(2.6rem,4.8vw,5.1rem)]">
          {greeting}, {firstName}.
        </h1>
        <p className="mt-5 mb-2.5 text-[17px] leading-relaxed">“{quote.text}”</p>
        <p className="welcome-src">{quote.source}</p>
      </div>
    </div>
  );
}
