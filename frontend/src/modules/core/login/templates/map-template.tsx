import { INDONESIA_PATH, INDONESIA_VIEWBOX, MAP_CITIES, MAP_HUB } from "@/modules/core/login/indonesia-map";
import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

/** A parcel arc from the warehouse: lifted more the farther the city lies. */
function arcPath(x: number, y: number): string {
  const midX = (MAP_HUB.x + x) / 2;
  const midY = Math.min(MAP_HUB.y, y) - 30 - Math.abs(x - MAP_HUB.x) * 0.09;
  return `M ${MAP_HUB.x} ${MAP_HUB.y} Q ${midX} ${midY} ${x} ${y}`;
}

/** Template 7: the map of Indonesia with parcels flying out of the company, form in a drawer. */
export function MapTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="min-h-svh md:grid md:grid-cols-[1fr_minmax(22rem,26rem)]">
      <div className="relative hidden overflow-hidden bg-[radial-gradient(1100px_700px_at_40%_45%,#1f2c24,#121611_75%)] md:block">
        <div className="login-rise absolute top-16 left-13 z-10 max-w-xl [animation-delay:0.4s]">
          <h2 className="text-[clamp(2.25rem,4vw,3.75rem)] leading-none font-extrabold tracking-[-0.04em] text-[#f3ecdd]">
            Dari gudang ke seluruh Nusantara.
          </h2>
          <p className="mt-3 text-base text-[#a9b3a0]">Setiap paket tercatat, dari dikemas sampai diterima.</p>
        </div>
        <svg className="absolute inset-x-0 top-[30%] h-[66%] w-full" viewBox={INDONESIA_VIEWBOX} aria-hidden="true">
          <path className="login-t7-land" d={INDONESIA_PATH} />
          {MAP_CITIES.map((city, i) => (
            <g key={city.name}>
              <path className="login-t7-arc" style={{ animationDelay: `${0.6 + i * 0.18}s` }} d={arcPath(city.x, city.y)} />
              <circle className="login-t7-city" style={{ animationDelay: `${1.5 + i * 0.18}s` }} cx={city.x} cy={city.y} r="4" />
              <text className="login-t7-label" style={{ animationDelay: `${1.6 + i * 0.18}s` }} x={city.x + 7} y={city.y - 7}>
                {city.name}
              </text>
            </g>
          ))}
          <circle className="login-t7-ping" cx={MAP_HUB.x} cy={MAP_HUB.y} r="9" />
          <circle className="login-t7-hub" cx={MAP_HUB.x} cy={MAP_HUB.y} r="7" />
          <text className="login-t7-label login-t7-hub-label" x={MAP_HUB.x} y={MAP_HUB.y + 26} textAnchor="middle">
            {brand.name.split(" ")[0] || brand.name}
          </text>
        </svg>
      </div>

      <div className="relative z-10 flex min-h-svh flex-col justify-between gap-10 border-l border-border bg-card px-6 py-8 sm:px-10">
        <div>
          <LoginRibbon background="radial-gradient(600px 200px at 40% 60%, #1f2c24, #121611)" className="-mx-6 -mt-8 mb-6 sm:-mx-10">
            <svg className="absolute inset-0 size-full" viewBox={INDONESIA_VIEWBOX} preserveAspectRatio="xMidYMid meet">
              <path className="login-t7-land" d={INDONESIA_PATH} />
            </svg>
          </LoginRibbon>
          <LoginBrandMark brand={brand} />
        </div>
        <div className="w-full max-w-sm">{renderForm("stacked")}</div>
        <LoginFooter brand={brand} />
      </div>
    </div>
  );
}
