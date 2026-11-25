import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

// Seventy fixed stars in the sky above the peak: [x, y, radius, delay s, duration s].
const STARS = Array.from({ length: 70 }, (_, i) => {
  const x = (i * 197.3) % 1376;
  const y = (i * 71.7) % 330;
  return [x, y, 0.6 + ((i * 7) % 12) / 10, (i % 9) * 0.33, 2 + (i % 4)] as const;
});

/** Template 4: the summit photo full screen, the form floating in a card on the right. */
export function SummitTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="relative min-h-svh overflow-hidden bg-[#0e0f0c]">
      <div className="absolute inset-0 hidden md:block">
        <img src="/banners/mountain.webp" alt="" className="absolute inset-0 size-full object-cover object-[30%_50%]" />
        <svg className="absolute inset-0 size-full" viewBox="0 0 1376 768" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <radialGradient id="login-halo">
              <stop offset="0" stopColor="#ffb35c" stopOpacity="0.55" />
              <stop offset="1" stopColor="#ff8a3c" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle className="login-t4-halo" cx="700" cy="260" r="260" fill="url(#login-halo)" />
          {STARS.map(([x, y, r, delay, duration]) => (
            <circle
              key={`${x}-${y}`}
              className="login-t4-star"
              cx={x}
              cy={y}
              r={r}
              style={{ animationDelay: `${delay}s`, animationDuration: `${duration}s` }}
            />
          ))}
          <path
            className="login-t4-constellation"
            d="M 180 140 L 260 110 L 330 170 L 300 240 L 220 220 Z M 1000 90 L 1080 130 L 1160 100 L 1220 180"
          />
        </svg>
        <div className="login-caption absolute bottom-10 left-12 max-w-md">
          <strong>Target bulan ini, satu langkah lagi.</strong>
          Lihat pencapaian timmu di Beranda setelah masuk.
        </div>
      </div>

      <div className="relative z-10 flex min-h-svh items-center justify-center px-4 py-10 md:justify-end md:pr-[6vw]">
        <div className="w-full max-w-md rounded-[20px] bg-card p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.55)] sm:p-9">
          <LoginRibbon image="/banners/mountain.webp" className="-mx-8 -mt-8 mb-6 rounded-t-[20px] sm:-mx-9 sm:-mt-9" />
          <LoginBrandMark brand={brand} className="mb-6" />
          {renderForm("stacked")}
          <LoginFooter brand={brand} className="mt-7" />
        </div>
      </div>
    </div>
  );
}
