import { useEffect, useState } from "react";

import { wibClock, wibDate, wibShiftLine } from "@/lib/wib-clock";
import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

const TICK_MS = 15_000;

/** Template 2: a forest photo with a giant live WIB clock on the left, form panel right. */
export function ClockTemplate({ brand, renderForm }: LoginTemplateProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const { hours, minutes } = wibClock(now);

  return (
    <div className="min-h-svh md:grid md:grid-cols-[1fr_minmax(24rem,32%)]">
      <div className="relative hidden overflow-hidden bg-[#0e0f0c] text-[#f3ecdd] md:block">
        <img src="/banners/growth.webp" alt="" className="login-drift absolute -inset-[4%] size-[108%] max-w-none object-cover" />
        <div className="login-ray left-[52%]" />
        <div className="login-ray left-[70%] w-[14%] [animation-delay:-4s]" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 to-transparent to-55%" />
        <div className="absolute top-16 left-13 z-10">
          <div className="login-t2-clock">
            {hours}
            <span className="login-t2-colon">.</span>
            {minutes}
          </div>
          <p className="login-rise mt-4 text-[17px] opacity-90 [animation-delay:0.5s]">{wibDate(now)} · WIB</p>
          <p className="login-rise mt-1.5 text-[15px] opacity-75 [animation-delay:0.6s]">{wibShiftLine(now)}</p>
        </div>
      </div>

      <div className="relative z-10 flex min-h-svh flex-col justify-between gap-10 bg-card px-6 py-8 sm:px-12 md:shadow-[-30px_0_60px_-20px_rgb(0_0_0/0.45)]">
        <div>
          <LoginRibbon image="/banners/growth.webp" className="-mx-6 -mt-8 mb-6 sm:-mx-12" />
          <LoginBrandMark brand={brand} />
        </div>
        <div className="w-full max-w-sm">{renderForm("stacked")}</div>
        <LoginFooter brand={brand} />
      </div>
    </div>
  );
}
