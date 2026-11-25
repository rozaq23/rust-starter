import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

// [left %, top %, delay s, duration s]: fixed, so a re-render never reshuffles them.
const FIREFLIES = [
  [22, 62, 2.6, 9], [35, 48, 4.1, 11], [48, 71, 3.2, 8], [57, 40, 6.5, 12], [64, 83, 2.9, 10], [71, 55, 7.8, 9],
  [79, 66, 5.1, 13], [86, 45, 3.7, 8], [30, 80, 8.9, 11], [42, 58, 6.1, 10], [68, 37, 9.4, 12], [90, 74, 4.6, 9],
] as const;

/** Template 1: form panel left; a light runs up the forest path on the right. */
export function PathTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="min-h-svh md:grid md:grid-cols-[minmax(24rem,34%)_1fr]">
      <div className="relative z-10 flex min-h-svh flex-col justify-between gap-10 bg-card px-6 py-8 sm:px-14 md:shadow-[30px_0_60px_-20px_rgb(0_0_0/0.45)]">
        <div>
          <LoginRibbon image="/banners/path.webp" className="-mx-6 -mt-8 mb-6 sm:-mx-14" />
          <LoginBrandMark brand={brand} />
        </div>
        <div className="w-full max-w-sm">{renderForm("stacked")}</div>
        <LoginFooter brand={brand} />
      </div>

      <div className="relative hidden overflow-hidden bg-[#0e0f0c] md:block">
        <img src="/banners/path.webp" alt="" className="login-settle absolute inset-0 size-full object-cover" />
        <svg className="absolute inset-0 size-full" viewBox="0 0 1376 768" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <filter id="login-bloom" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="login-sun">
              <stop offset="0" stopColor="#ffe2a8" stopOpacity="0.9" />
              <stop offset="1" stopColor="#ffb35c" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle className="login-t1-sun" cx="690" cy="440" r="190" fill="url(#login-sun)" />
          <path
            className="login-t1-trail"
            filter="url(#login-bloom)"
            d="M 610 790 C 600 720, 830 680, 800 620 S 650 570, 700 530 S 735 500, 690 470"
          />
        </svg>
        {FIREFLIES.map(([left, top, delay, duration]) => (
          <span
            key={`${left}-${top}`}
            className="login-firefly"
            style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s`, animationDuration: `${duration}s` }}
          />
        ))}
        <div className="login-caption absolute bottom-10 left-12 max-w-md">
          <strong>Satu jalan untuk semua bagian.</strong>
          Gudang, keuangan, tim, dan pemasaran bekerja dari data yang sama.
        </div>
      </div>
    </div>
  );
}
