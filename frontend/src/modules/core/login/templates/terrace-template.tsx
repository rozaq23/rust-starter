import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

// Back to front: lighter, higher rice terraces first.
const BANDS = ["#7fa26a", "#5f8a55", "#4b7447", "#36593a", "#24402a"] as const;

function bandPath(i: number, closed: boolean): string {
  const w = 1200;
  const amp = 22 + i * 4;
  const edge = `M0 ${60 + i * 4} C ${w * 0.2} ${60 - amp}, ${w * 0.4} ${60 + amp}, ${w * 0.6} 60 S ${w * 0.9} ${60 - amp}, ${w} 60`;
  return closed ? `${edge} L ${w} 200 L 0 200 Z` : edge;
}

/** Template 8: the form in the morning sky, terraced fields swaying beneath it. */
export function TerraceTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="relative min-h-svh overflow-hidden bg-[linear-gradient(to_bottom,#f2b25c_0%,#e5946a_32%,#6f8a5e_58%,#2e4632_100%)]">
      <div className="login-t8-sun absolute top-[9%] left-1/2 size-[520px] -translate-x-1/2 rounded-full" />
      {BANDS.map((color, i) => (
        <div
          key={color}
          className="login-t8-band absolute -left-[10%] h-[40%] w-[120%]"
          style={{ top: `${52 + i * 9}%`, animationDelay: `${0.2 + i * 0.15}s, ${i * 0.7}s`, animationDuration: `1.2s, ${7 + i * 2}s` }}
        >
          <svg className="block size-full" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true">
            <path fill={color} d={bandPath(i, true)} />
            <path fill="none" stroke="rgb(255 240 200 / 0.25)" strokeWidth="2" d={bandPath(i, false)} />
          </svg>
        </div>
      ))}

      <div className="relative z-10 flex min-h-svh items-start justify-center px-4 pt-[6vh] pb-10">
        <div className="w-full max-w-md rounded-[20px] bg-card p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.55)]">
          <LoginRibbon background="linear-gradient(to bottom, #f2b25c, #e5946a 45%, #6f8a5e 70%, #2e4632)" className="-mx-8 -mt-8 mb-6 rounded-t-[20px]">
            <svg className="absolute inset-x-0 bottom-0 h-1/2 w-full" viewBox="0 0 1200 200" preserveAspectRatio="none">
              <path fill="#4b7447" d={bandPath(2, true)} />
            </svg>
          </LoginRibbon>
          <LoginBrandMark brand={brand} className="mb-6" />
          {renderForm("stacked")}
          <LoginFooter brand={brand} className="mt-7" />
        </div>
      </div>
    </div>
  );
}
