import { useStore } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { z } from "zod";

import "./login.css";

import { RequiredMark } from "@/components/field-label";
import { FieldErrors, submitHandler, useAppForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiClientError } from "@/lib/api-error";
import { login, verifyMfa } from "@/lib/auth";
import { DevQuickLogin } from "./dev-quick-login";
import { cn } from "@/lib/utils";

import { greetingNow } from "@/lib/clock";

export type LoginFormLayout = "stacked" | "row";

// How long the brand colour floods the screen before the dashboard opens.
const FLOOD_MS = 700;

// One schema per step; each covers every field so either fits the same form.
type LoginValues = { email: string; password: string; code: string };
const passwordStep: z.ZodType<LoginValues, LoginValues> = z.object({
  email: z.string().min(1, "Email wajib diisi.").pipe(z.email("Email tidak valid.")),
  password: z.string().min(1, "Kata sandi wajib diisi."),
  code: z.string(),
});
const mfaStep: z.ZodType<LoginValues, LoginValues> = z.object({
  email: z.string(),
  password: z.string(),
  code: z.string().trim().min(1, "Kode verifikasi wajib diisi."),
});

/** Errors exist only after a submit was tried (validation runs on submit). */
const isInvalid = (field: { state: { meta: { errors: unknown[] } } }) => field.state.meta.errors.length > 0;

/** The one login form every template places; only its layout varies. */
export function LoginForm({ layout }: { layout: LoginFormLayout }) {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  // Set after the password step when the account has 2FA on.
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [flood, setFlood] = useState<{ x: number; y: number } | null>(null);
  // Fixed at mount: a greeting that flips mid-typing would read as a glitch.
  const greeting = useMemo(() => greetingNow(), []);
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  const form = useAppForm({
    defaultValues: { email: "", password: "", code: "" },
    validators: { onSubmit: mfaToken ? mfaStep : passwordStep },
    onSubmit: async ({ value }) => {
      if (flood) return;
      setErrorMessage("");
      try {
        const result = mfaToken ? await verifyMfa(mfaToken, value.code) : await login(value.email, value.password);
        if (result.mfaRequired) {
          setMfaToken(result.mfaToken);
          return;
        }
        enter(submitRef.current);
      } catch (error) {
        fail(error);
      }
    },
  });
  const isLoading = useStore(form.store, (s) => s.isSubmitting);

  // The field moves between templates, so the cursor goes to it: password once the browser filled email.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const target = emailRef.current?.value ? passwordRef.current : emailRef.current;
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function shake() {
    const el = formRef.current;
    if (!el) return;
    el.classList.remove("login-shake");
    // Reading layout restarts the animation, so a second failure shakes again.
    void el.offsetWidth;
    el.classList.add("login-shake");
  }

  /** Signed in: flood the screen from `origin`, then open the dashboard. */
  function enter(origin: HTMLElement | null) {
    toast.success("Login berhasil!");
    const rect = origin?.getBoundingClientRect();
    setFlood({ x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2, y: rect ? rect.top + rect.height / 2 : window.innerHeight / 2 });
    window.setTimeout(() => navigate({ to: "/dashboard" }), FLOOD_MS);
  }

  function fail(error: unknown) {
    const message = error instanceof ApiClientError ? error.userMessage : "Terjadi kesalahan saat login.";
    toast.error(message);
    setErrorMessage(message);
    shake();
  }

  const row = layout === "row";

  return (
    <>
      <form
        ref={formRef}
        noValidate
        onSubmit={submitHandler(form)}
        className={cn("login-form flex flex-col gap-4", row && "md:grid md:grid-cols-[1fr_1fr_auto] md:items-end md:gap-x-4")}
      >
        <div className={cn("login-rise flex flex-col gap-1", row && "md:col-span-3")}>
          <h1 className="text-4xl font-extrabold leading-none tracking-[-0.035em] sm:text-[2.6rem]">{greeting}</h1>
          <p className={cn("text-[15px] text-muted-foreground", row && "md:hidden")}>
            Masuk untuk melanjutkan pekerjaanmu hari ini.
          </p>
        </div>

        {mfaToken ? (
          <form.AppField name="code">
            {(field) => (
              <Field data-invalid={isInvalid(field) || undefined} className={cn("login-rise gap-1.5", row && "md:col-span-2")}>
                <FieldLabel htmlFor="mfa-code" className="text-[13.5px] font-semibold">
                  Kode verifikasi <RequiredMark />
                </FieldLabel>
                <Input
                  id="mfa-code"
                  name={field.name}
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode="text"
                  placeholder="6 digit dari aplikasi authenticator, atau kode pemulihan"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  aria-invalid={isInvalid(field)}
                  disabled={isLoading}
                  className="h-11 text-[15px] tracking-widest"
                />
                <FieldErrors />
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => {
                    setMfaToken(null);
                    form.resetField("code");
                    setErrorMessage("");
                  }}
                  className="h-auto self-start p-0 font-semibold text-muted-foreground"
                >
                  <ArrowLeft /> Kembali ke email & kata sandi
                </Button>
              </Field>
            )}
          </form.AppField>
        ) : (
          <>
            <form.AppField name="email">
              {(field) => (
                <Field data-invalid={isInvalid(field) || undefined} className="login-rise gap-1.5">
                  <FieldLabel htmlFor="email" className="text-[13.5px] font-semibold">
                    Email <RequiredMark />
                  </FieldLabel>
                  <Input
                    ref={emailRef}
                    id="email"
                    name={field.name}
                    type="email"
                    autoComplete="username"
                    placeholder="nama@perusahaan.com"
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    aria-invalid={isInvalid(field)}
                    disabled={isLoading}
                    className="h-11 text-[15px]"
                  />
                  <FieldErrors />
                </Field>
              )}
            </form.AppField>

            <form.AppField name="password">
              {(field) => (
                <Field data-invalid={isInvalid(field) || undefined} className="login-rise gap-1.5">
                  <div className="flex items-center justify-between">
                    <FieldLabel htmlFor="password" className="text-[13.5px] font-semibold">
                      Kata sandi <RequiredMark />
                    </FieldLabel>
                    <Link
                      to="/forgot-password"
                      className="text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline"
                    >
                      Lupa kata sandi?
                    </Link>
                  </div>
                  <div className="relative">
                    <Input
                      ref={passwordRef}
                      id="password"
                      name={field.name}
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Kata sandi"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      onBlur={field.handleBlur}
                      aria-invalid={isInvalid(field)}
                      disabled={isLoading}
                      className="h-11 pr-24 text-[15px]"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute top-1/2 right-1.5 h-8 -translate-y-1/2 text-xs font-semibold text-muted-foreground"
                    >
                      {showPassword ? "Sembunyikan" : "Lihat"}
                    </Button>
                  </div>
                  <FieldErrors />
                </Field>
              )}
            </form.AppField>
          </>
        )}

        <form.AppForm>
          <form.SubmitButton
            ref={submitRef}
            className={cn("login-rise h-11 w-full text-[15px] font-bold", row && "md:w-40")}
            disabled={Boolean(flood)}
          >
            {isLoading ? <Loader2 className="animate-spin" /> : mfaToken ? "Verifikasi" : "Masuk"}
          </form.SubmitButton>
        </form.AppForm>

        {errorMessage && (
          <p role="alert" className={cn("text-sm leading-snug text-destructive", row && "md:col-span-3")}>
            {errorMessage}
          </p>
        )}

        {!mfaToken && (
          <DevQuickLogin
            className={cn(row && "md:col-span-3")}
            disabled={isLoading || Boolean(flood)}
            onDone={enter}
            onError={fail}
          />
        )}
      </form>

      {/* Portaled: a backdrop-filter card would otherwise trap this fixed overlay inside itself. */}
      {flood &&
        createPortal(
          <div
            className="login-root login-flood"
            style={{ "--flood-x": `${flood.x}px`, "--flood-y": `${flood.y}px` } as React.CSSProperties}
          >
            <span>Membuka beranda…</span>
          </div>,
          document.body,
        )}
    </>
  );
}
