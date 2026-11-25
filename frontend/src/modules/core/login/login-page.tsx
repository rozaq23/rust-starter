import { Suspense, useCallback, useEffect, useMemo } from "react";

import { useSettings } from "@/contexts/settings-context";
import { env } from "@/env";

import { LoginForm } from "./login-form";
import type { LoginFormLayout } from "./login-form";
import type { LoginBrand } from "./login-parts";
import { LOGIN_TEMPLATES } from "./login-templates";
import { parseTemplateParam, pickTemplate, readLastTemplate, writeLastTemplate } from "@/lib/random-template";

import "./login.css";

const STORAGE_KEY = "nn.login-template";

/** The login screen: one of ten layouts, random per visit unless `?template=N` pins one. */
export function LoginPage({ templateParam }: { templateParam?: number }) {
  const { settings } = useSettings();
  const count = LOGIN_TEMPLATES.length;
  const index = useMemo(
    () => parseTemplateParam(templateParam, count) ?? pickTemplate(readLastTemplate(STORAGE_KEY, count), count),
    [templateParam, count],
  );

  useEffect(() => {
    writeLastTemplate(STORAGE_KEY, index);
  }, [index]);

  const brand: LoginBrand = {
    name: settings?.app_name || "Starter Admin",
    logoUrl: settings?.app_logo
      ? `${import.meta.env.DEV ? "" : (env.VITE_SERVER_URL ?? "")}${settings.app_logo}`
      : "/logo.svg",
  };
  const renderForm = useCallback((layout: LoginFormLayout) => <LoginForm layout={layout} />, []);

  // A template not built yet falls back to the first, so a stale index never blanks the page.
  const Template = LOGIN_TEMPLATES[index] ?? LOGIN_TEMPLATES[0];

  return (
    <div className="login-root min-h-svh bg-background text-foreground">
      <Suspense fallback={null}>
        <Template brand={brand} renderForm={renderForm} />
      </Suspense>
    </div>
  );
}
