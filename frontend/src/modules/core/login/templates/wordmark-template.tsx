import { LoginBrandMark, LoginFooter, LoginRibbon } from "@/modules/core/login/login-parts";
import type { LoginTemplateProps } from "@/modules/core/login/login-parts";

/** Template 10: the company name in giant letters, the form in a card at the bottom right. */
export function WordmarkTemplate({ brand, renderForm }: LoginTemplateProps) {
  // The wordmark is the first word of the app name ("Starter" from "Starter Admin").
  const word = brand.name.split(" ")[0] || brand.name;

  return (
    <div className="relative min-h-svh overflow-hidden bg-[radial-gradient(1100px_700px_at_20%_90%,#3b2a22,#141613_70%)] text-[#f3ecdd]">
      <div className="absolute top-[9vh] left-[4vw] hidden md:block" aria-hidden="true">
        <div className="login-t10-word">
          {[...word].map((letter, i) => (
            <span
              // oxlint-disable-next-line react/no-array-index-key -- letters repeat; position is their identity
              key={i}
              style={{ animationDelay: `${0.15 + i * 0.06}s, ${2 + i * 0.06}s` }}
            >
              {letter}
            </span>
          ))}
        </div>
      </div>
      <p className="login-rise absolute bottom-[8vh] left-[4.4vw] hidden max-w-md text-lg leading-relaxed text-[#c9bfae] [animation-delay:1.4s] md:block">
        Satu sistem untuk gudang, keuangan, tim, dan pemasaran.
      </p>

      <div className="relative z-10 flex min-h-svh items-center justify-center px-4 py-10 md:items-end md:justify-end md:pr-[4vw] md:pb-[5vh]">
        <div className="w-full max-w-md rounded-[20px] bg-card p-7 text-card-foreground shadow-[0_40px_80px_-30px_rgb(0_0_0/0.55)]">
          <LoginRibbon background="radial-gradient(400px 160px at 20% 90%, #3b2a22, #141613)" className="-mx-7 -mt-7 mb-6 rounded-t-[20px]">
            <span className="absolute -bottom-6 left-4 text-[8rem] leading-none font-extrabold tracking-[-0.07em] text-[#f3ecdd]">{word.charAt(0)}</span>
          </LoginRibbon>
          <LoginBrandMark brand={brand} className="mb-6" />
          {renderForm("stacked")}
          <LoginFooter brand={brand} className="mt-7" />
        </div>
      </div>
    </div>
  );
}
