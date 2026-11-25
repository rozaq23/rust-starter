import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

/** Template 5: the sunrise photo on top, the form laid out as one row beneath it. */
export function DawnTemplate({ brand, renderForm }: LoginTemplateProps) {
  return (
    <div className="flex min-h-svh flex-col">
      <div className="relative hidden flex-1 overflow-hidden bg-[#05060a] md:block">
        <img src="/banners/sunrise.webp" alt="" className="login-t5-photo absolute inset-0 size-full object-cover object-[50%_62%]" />
        <div className="login-t5-night absolute inset-0" />
        <div className="login-caption absolute bottom-8 left-[6vw] max-w-md [animation-delay:3.2s]">
          <strong>Hari baru, antrean baru.</strong>
          Pesanan yang masuk semalam sudah menunggu.
        </div>
      </div>

      <div className="relative z-10 flex flex-1 flex-col justify-between gap-8 bg-card px-6 py-8 md:flex-none md:px-[6vw] md:py-7 md:shadow-[0_-20px_50px_-20px_rgb(0_0_0/0.5)]">
        <div>
          <LoginRibbon image="/banners/sunrise.webp" className="-mx-6 -mt-8 mb-6" />
          <LoginBrandMark brand={brand} />
        </div>
        <div className="w-full max-w-sm md:max-w-5xl">{renderForm("row")}</div>
        <LoginFooter brand={brand} />
      </div>
    </div>
  );
}
