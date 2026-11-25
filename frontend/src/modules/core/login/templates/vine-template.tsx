import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

// [x, y, angle, length, brand-coloured]: fixed leaf spots along the stems.
const LEAVES = [
  [150, 560, -30, 50, false], [200, 470, 25, 44, false], [80, 270, -50, 40, true], [235, 300, 40, 52, false],
  [190, 160, -20, 46, false], [310, 35, 15, 42, false], [850, 120, -40, 48, false], [860, 270, 30, 54, false],
  [905, 500, -55, 40, true], [770, 470, 50, 50, false], [790, 620, -25, 46, false], [700, 755, 20, 42, false],
] as const;

function leafPath(length: number): string {
  const w = length * 0.38;
  return `M0 0 C ${length * 0.25} ${-w}, ${length * 0.75} ${-w}, ${length} 0 C ${length * 0.75} ${w}, ${length * 0.25} ${w}, 0 0 Z`;
}

/** Template 3: a centred card, with a vine drawing itself around it. */
export function VineTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="relative grid min-h-svh place-items-center overflow-hidden bg-[radial-gradient(1200px_700px_at_50%_45%,color-mix(in_oklab,#8fb87a_18%,var(--background)),var(--background)_70%)] px-4 py-10">
      <svg
        className="pointer-events-none absolute top-1/2 left-1/2 hidden h-[min(860px,120vh)] w-[min(1100px,140vw)] -translate-x-1/2 -translate-y-1/2 sm:block"
        viewBox="0 0 980 780"
        aria-hidden="true"
      >
        <path className="login-t3-stem" d="M 120 760 C 160 600, 60 520, 170 420 S 260 250, 200 120 S 260 30, 330 20" />
        <path className="login-t3-stem login-t3-thin" d="M 170 420 C 110 380, 70 330, 80 270" />
        <path className="login-t3-stem [animation-delay:0.25s]" d="M 870 20 C 820 160, 930 240, 820 350 S 730 520, 800 640 S 760 740, 680 765" />
        <path className="login-t3-stem login-t3-thin [animation-delay:0.8s]" d="M 820 350 C 880 380, 920 430, 905 500" />
        {LEAVES.map(([x, y, angle, length, brandLeaf], i) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${angle})`}>
            <path
              className={brandLeaf ? "login-t3-leaf login-t3-leaf-brand" : "login-t3-leaf"}
              style={{ animationDelay: `${0.9 + i * 0.12}s, ${1.9 + i * 0.12}s` }}
              d={leafPath(length)}
            />
          </g>
        ))}
      </svg>

      <div className="relative z-10 w-full max-w-md rounded-[22px] bg-card p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.45)] sm:p-11">
        <LoginRibbon background="radial-gradient(300px 140px at 50% 100%, color-mix(in oklab, #8fb87a 30%, var(--card)), var(--card))" className="-mx-8 -mt-8 mb-6 rounded-t-[22px] sm:-mx-11 sm:-mt-11">
          <svg className="absolute inset-0 size-full" viewBox="0 0 400 112" preserveAspectRatio="xMidYMid slice">
            <path className="login-t3-stem" d="M 20 112 C 80 60, 140 100, 200 50 S 320 20, 390 40" />
            <g transform="translate(120 82) rotate(-30)"><path className="login-t3-leaf" d={leafPath(34)} /></g>
            <g transform="translate(250 38) rotate(25)"><path className="login-t3-leaf login-t3-leaf-brand" d={leafPath(30)} /></g>
          </svg>
        </LoginRibbon>
        <LoginBrandMark brand={brand} className="mb-7" />
        {renderForm("stacked")}
        <LoginFooter brand={brand} className="mt-8" />
      </div>
    </div>
  );
}
