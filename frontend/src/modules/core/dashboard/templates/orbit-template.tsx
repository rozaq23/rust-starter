import type { WelcomeTemplateProps } from "@/modules/core/dashboard/welcome-templates";

// [ring size as a multiple of the planet, tilt, period]
const RINGS = [
  [1.5, "10deg", "14s"],
  [1.95, "-20deg", "22s"],
  [2.45, "35deg", "32s"],
] as const;

/** Template 3: the quote's photo as a glowing planet with three orbiting satellites. */
export function OrbitTemplate({ greeting, firstName, date, quote }: WelcomeTemplateProps) {
  return (
    <div className="grid size-full items-center md:grid-cols-2">
      <div className="z-10 px-6 sm:pl-[7vw]">
        <p className="welcome-date welcome-in">{date}</p>
        <h1 className="welcome-greet welcome-in mt-3.5 text-[clamp(3rem,5.4vw,5.75rem)] [animation-delay:0.15s]">
          {greeting},
          <br />
          {firstName}.
        </h1>
        <p className="welcome-in mt-6 mb-2.5 max-w-lg text-lg leading-relaxed [animation-delay:0.9s]">“{quote.text}”</p>
        <p className="welcome-src welcome-in [animation-delay:1s]">{quote.source}</p>
      </div>
      <div className="relative hidden h-full place-items-center [perspective:1200px] md:grid">
        {RINGS.map(([scale, tilt, period]) => (
          <div
            key={period}
            className="welcome-orbit-ring"
            style={{ "--ring-scale": scale, "--ring-tilt": tilt, "--ring-period": period } as React.CSSProperties}
          >
            <i />
          </div>
        ))}
        <div className="welcome-planet welcome-in">
          <img src={quote.image} alt="" className="size-full object-cover" />
        </div>
      </div>
    </div>
  );
}
