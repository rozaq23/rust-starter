import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { z } from "zod";
import { ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { FieldErrors, submitHandler, useAppForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Skeleton } from "@/components/ui/skeleton";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";
import { ActiveBadge } from "@/components/active-badge";

type Step = { name: "idle" } | { name: "enrolling"; secret: string; otpauthUri: string } | { name: "recovery"; codes: string[] };

const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/, "Masukkan 6 digit kode dari aplikasi authenticator.") });

const onError = (e: unknown) => toast.error(e instanceof ApiClientError ? e.userMessage : "Terjadi kesalahan.");

/** A 6-digit TOTP code form: the code field, then the buttons passed in. */
function useCodeForm(submit: (code: string) => Promise<void>) {
  return useAppForm({
    defaultValues: { code: "" },
    validators: { onSubmit: codeSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await submit(value.code);
      } catch (e) {
        onError(e);
        return;
      }
      formApi.reset();
    },
  });
}

/** Two-factor (TOTP) enrollment (T2.21). */
export function TwoFactorCard() {
  const queryClient = useQueryClient();
  const status = $api.useQuery("get", "/api/internal/auth/mfa/status");
  const enroll = $api.useMutation("post", "/api/internal/auth/mfa/enroll");

  const [step, setStep] = useState<Step>({ name: "idle" });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/auth/mfa/status"] }),
      // The profile carries `mfaSetupRequired`, which the layout gate reads.
      queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/me/profile"] }),
    ]);

  const startEnroll = () =>
    enroll.mutate(
      {},
      {
        onSuccess: (data) => setStep({ name: "enrolling", secret: data.secret, otpauthUri: data.otpauthUri }),
        onError,
      },
    );

  const enabled = status.data?.enabled ?? false;

  return (
    <SectionCard
      icon={Smartphone}
      title="Autentikasi dua faktor"
      className="h-full"
      action={status.isLoading ? null : <ActiveBadge active={enabled} />}
      bodyClassName="space-y-3 p-4"
    >
        {step.name === "idle" && (
          <p className="text-sm text-muted-foreground">Minta kode dari aplikasi authenticator setiap kali masuk.</p>
        )}
        {status.isLoading && <Skeleton className="h-9 w-40" />}

        {/* Enabled → offer disable */}
        {!status.isLoading && enabled && step.name === "idle" && <DisableForm onDisabled={refresh} />}

        {/* Disabled, idle → start enroll */}
        {!status.isLoading && !enabled && step.name === "idle" && (
          <Button onClick={startEnroll} disabled={enroll.isPending}>
            <ShieldCheck className="size-4" /> Aktifkan 2FA
          </Button>
        )}

        {/* Enrolling → QR + confirm */}
        {step.name === "enrolling" && (
          <ConfirmEnrollForm
            secret={step.secret}
            otpauthUri={step.otpauthUri}
            onConfirmed={(codes) => {
              setStep({ name: "recovery", codes });
              void refresh();
            }}
            onCancel={() => setStep({ name: "idle" })}
          />
        )}

        {/* Recovery codes shown once */}
        {step.name === "recovery" && (
          <div className="grid gap-3">
            <div className="text-sm font-medium text-warning">
              Simpan kode pemulihan ini — hanya ditampilkan sekali.
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 font-mono text-sm">
              {step.codes.map((c) => <span key={c}>{c}</span>)}
            </div>
            <Button className="w-fit" onClick={() => setStep({ name: "idle" })}>
              Selesai
            </Button>
          </div>
        )}
    </SectionCard>
  );
}

/** The 6-slot OTP input bound to the form's `code` field, with its error under it. */
function CodeField({ form }: { form: ReturnType<typeof useCodeForm> }) {
  // AppField, not Field: it provides the field context FieldErrors reads.
  return (
    <form.AppField name="code">
      {(field) => (
        <div className="grid gap-1.5">
          <InputOTP maxLength={6} value={field.state.value} onChange={field.handleChange} onBlur={field.handleBlur}>
            <InputOTPGroup>
              {rangeKeys(6, "otp").map((k, i) => <InputOTPSlot key={k} index={i} />)}
            </InputOTPGroup>
          </InputOTP>
          <FieldErrors />
        </div>
      )}
    </form.AppField>
  );
}

function DisableForm({ onDisabled }: { onDisabled: () => Promise<unknown> }) {
  const disable = $api.useMutation("post", "/api/internal/auth/mfa/disable");
  const form = useCodeForm(async (code) => {
    await disable.mutateAsync({ body: { code } });
    toast.success("2FA dinonaktifkan.");
    void onDisabled();
  });

  return (
    <form noValidate onSubmit={submitHandler(form)} className="grid gap-1.5">
      <span className="text-sm text-muted-foreground">Masukkan kode untuk menonaktifkan</span>
      {/* items-start: the button stays beside the OTP boxes when an error shows under them. */}
      <div className="flex items-start gap-3">
        <CodeField form={form} />
        <form.AppForm>
          <form.SubmitButton variant="destructive">
            <ShieldOff className="size-4" /> Nonaktifkan
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  );
}

function ConfirmEnrollForm({
  secret,
  otpauthUri,
  onConfirmed,
  onCancel,
}: {
  secret: string;
  otpauthUri: string;
  onConfirmed: (recoveryCodes: string[]) => void;
  onCancel: () => void;
}) {
  const confirm = $api.useMutation("post", "/api/internal/auth/mfa/enroll/confirm");
  const form = useCodeForm(async (code) => {
    const data = await confirm.mutateAsync({ body: { code } });
    onConfirmed(data.recoveryCodes);
  });

  return (
    <form noValidate onSubmit={submitHandler(form)} className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div className="rounded-lg border bg-white p-3">
        <QRCodeSVG value={otpauthUri} size={160} />
      </div>
      <div className="grid gap-3">
        <div className="text-sm text-muted-foreground">
          Pindai QR dengan aplikasi authenticator, atau masukkan kunci manual:
          <code className="mt-1 block break-all rounded bg-muted px-2 py-1 font-mono text-xs">{secret}</code>
        </div>
        <CodeField form={form} />
        <div className="flex gap-2">
          <form.AppForm>
            <form.SubmitButton>Konfirmasi</form.SubmitButton>
          </form.AppForm>
          <Button type="button" variant="outline" onClick={onCancel}>
            Batal
          </Button>
        </div>
      </div>
    </form>
  );
}
