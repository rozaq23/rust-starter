import type { ReactNode } from "react";

import type { LoginFormLayout } from "./login-form";

export type LoginBrand = { name: string; logoUrl: string };

/** What every template receives: the brand, and the one form to place wherever it likes. */
export type LoginTemplateProps = {
  brand: LoginBrand;
  renderForm: (layout: LoginFormLayout) => ReactNode;
};

/** Logo chip plus app name, the brand row most templates put above the form. */
export function LoginBrandMark({ brand, className }: { brand: LoginBrand; className?: string }) {
  return (
    <div className={`login-rise flex items-center gap-2.5 text-[15px] font-extrabold ${className ?? ""}`}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-card shadow-sm ring-1 ring-border">
        <img src={brand.logoUrl} alt="" className="h-4.5 w-auto object-contain" />
      </span>
      {brand.name}
    </div>
  );
}

/** Copyright line; the year is the build's, not a live clock. */
export function LoginFooter({ brand, className }: { brand: LoginBrand; className?: string }) {
  return <p className={`text-[12.5px] text-muted-foreground ${className ?? ""}`}>© {COPYRIGHT_YEAR} {brand.name}</p>;
}

const COPYRIGHT_YEAR = new Date().getFullYear();

/** Phone-only strip above the form, so the chosen template still shows when its stage is hidden. */
export function LoginRibbon({
  image,
  background,
  className,
  children,
}: {
  image?: string;
  background?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`relative h-28 overflow-hidden md:hidden ${className ?? ""}`}
      style={background ? { background } : undefined}
      aria-hidden="true"
    >
      {image && <img src={image} alt="" className="login-settle absolute inset-0 size-full object-cover" />}
      {children}
    </div>
  );
}
