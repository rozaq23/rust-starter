import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

// Building facades in vision.webp pixels (1600×1067); lights fall only inside these, never in the sky.
const FACADES = [
  { x: 40, y: 380, w: 520, h: 620 },
  { x: 540, y: 430, w: 320, h: 570 },
  { x: 965, y: 510, w: 330, h: 490 },
] as const;

// A small LCG: fixed window positions, no reshuffle between renders.
const WINDOWS = (() => {
  let seed = 7;
  const next = () => (seed = (seed * 9301 + 49_297) % 233_280) / 233_280;
  return Array.from({ length: 150 }, (_, i) => {
    const f = FACADES[i % FACADES.length];
    return { x: f.x + next() * f.w, y: f.y + next() * f.h, delay: 0.3 + next() * 3.7 };
  });
})();

/** Template 9: headline and form on the left, office towers lighting up in a framed photo. */
export function CityTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="min-h-svh bg-card md:grid md:grid-cols-[1fr_58%]">
      <div className="flex min-h-svh flex-col justify-start gap-6 overflow-y-auto px-6 py-10 sm:px-16 md:justify-center">
        <h2 className="login-rise hidden text-[clamp(2rem,3vw,3.1rem)] leading-[1.02] font-extrabold tracking-[-0.04em] md:block">
          Rekan kerjamu sudah mulai.
        </h2>
        <LoginRibbon image="/banners/vision.webp" className="-mx-6 -mt-10 sm:-mx-16" />
        <LoginBrandMark brand={brand} />
        <div className="w-full max-w-sm">{renderForm("stacked")}</div>
        <LoginFooter brand={brand} />
      </div>

      <div className="relative m-6 ml-0 hidden overflow-hidden rounded-[26px] bg-[#0e0f0c] md:block">
        <svg className="absolute inset-0 size-full" viewBox="0 0 1600 1067" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <image href="/banners/vision.webp" width="1600" height="1067" className="login-t9-photo" />
          {WINDOWS.map((w) => (
            <rect
              key={`${w.x}-${w.y}`}
              className="login-t9-window"
              x={w.x}
              y={w.y}
              width="7"
              height="5"
              style={{ animationDelay: `${w.delay}s` }}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
