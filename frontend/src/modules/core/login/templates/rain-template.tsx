import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

// Deterministic spreads, so a re-render never reshuffles the rain.
const DROPS = Array.from({ length: 70 }, (_, i) => ({
  left: (i * 37.3) % 100,
  duration: 0.6 + ((i * 13) % 50) / 100,
  delay: ((i * 17) % 150) / 100,
  opacity: 0.3 + ((i * 7) % 60) / 100,
}));
// A small LCG for the beads: modular steps on two axes line them up into dotted rows.
const BEADS = (() => {
  let seed = 11;
  const next = () => (seed = (seed * 9301 + 49_297) % 233_280) / 233_280;
  return Array.from({ length: 30 }, () => ({
    left: 2 + next() * 96,
    top: next() * 70,
    size: 5 + next() * 10,
    duration: 5 + next() * 6,
    delay: next() * 6,
  }));
})();

/** Template 6: tropical rain on the glass, the form behind a frosted pane in the middle. */
export function RainTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="relative grid min-h-svh place-items-center overflow-hidden bg-[radial-gradient(1000px_700px_at_70%_30%,#2f4a3b,#0f1712_70%)] px-4 py-10">
      <div className="login-t6-glow absolute inset-0" />
      {DROPS.map((d) => (
        <span
          key={`d${d.left}`}
          className="login-t6-drop"
          style={{ left: `${d.left}%`, animationDuration: `${d.duration}s`, animationDelay: `${d.delay}s`, opacity: d.opacity }}
        />
      ))}
      <div className="login-caption absolute bottom-10 left-12 hidden max-w-sm lg:block">
        <strong>Hujan di luar, pesanan tetap jalan.</strong>
        Kurir menjemput sesuai jadwal.
      </div>

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/15 bg-card/60 p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] backdrop-blur-xl backdrop-saturate-150 sm:p-10">
        <LoginRibbon background="radial-gradient(400px 160px at 70% 30%, #2f4a3b, #0f1712)" className="-mx-8 -mt-8 mb-6 rounded-t-3xl sm:-mx-10 sm:-mt-10">
            <div className="login-t6-ribbon absolute inset-0" />
          </LoginRibbon>
          <LoginBrandMark brand={brand} className="mb-6" />
        {renderForm("stacked")}
        <LoginFooter brand={brand} className="mt-7" />
      </div>

      {BEADS.map((b) => (
        <span
          key={`b${b.left}-${b.top}`}
          className="login-t6-bead"
          style={{
            left: `${b.left}%`,
            top: `${b.top}%`,
            width: b.size,
            height: b.size * 1.15,
            animationDuration: `${b.duration}s`,
            animationDelay: `${b.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
