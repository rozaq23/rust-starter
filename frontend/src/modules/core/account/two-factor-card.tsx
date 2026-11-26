import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Skeleton } from "@/components/ui/skeleton";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";
import { ActiveBadge } from "@/components/active-badge";

type Step = { name: "idle" } | { name: "enrolling"; secret: string; otpauthUri: string } | { name: "recovery"; codes: string[] };

/** Two-factor (TOTP) enrollment (T2.21). */
export function TwoFactorCard() {
  const queryClient = useQueryClient();
  const status = $api.useQuery("get", "/api/auth/mfa/status");
  const enroll = $api.useMutation("post", "/api/auth/mfa/enroll");
  const confirm = $api.useMutation("post", "/api/auth/mfa/enroll/confirm");
  const disable = $api.useMutation("post", "/api/auth/mfa/disable");

  const [step, setStep] = useState<Step>({ name: "idle" });
  const [code, setCode] = useState("");

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["get", "/api/auth/mfa/status"] }),
      // The profile carries `mfaSetupRequired`, which the layout gate reads.
      queryClient.invalidateQueries({ queryKey: ["get", "/api/me/profile"] }),
    ]);
  const onError = (e: unknown) =>
    toast.error(e instanceof ApiClientError ? e.userMessage : "Terjadi kesalahan.");

  const startEnroll = () =>
    enroll.mutate(
      {},
      {
        onSuccess: (data) => setStep({ name: "enrolling", secret: data.secret, otpauthUri: data.otpauthUri }),
        onError,
      },
    );

  const confirmEnroll = () =>
    confirm.mutate(
      { body: { code } },
      {
        onSuccess: (data) => {
          setStep({ name: "recovery", codes: data.recoveryCodes });
          setCode("");
          void refresh();
        },
        onError,
      },
    );

  const disable2fa = () =>
    disable.mutate(
      { body: { code } },
      {
        onSuccess: () => {
          toast.success("2FA dinonaktifkan.");
          setCode("");
          void refresh();
        },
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
        {!status.isLoading && enabled && step.name === "idle" && (
          <div className="flex items-end gap-3">
            <div className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">Masukkan kode untuk menonaktifkan</span>
              <InputOTP maxLength={6} value={code} onChange={setCode}>
                <InputOTPGroup>
                  {rangeKeys(6, "otp").map((k, i) => <InputOTPSlot key={k} index={i} />)}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <Button variant="destructive" disabled={code.length !== 6 || disable.isPending} onClick={disable2fa}>
              <ShieldOff className="size-4" /> Nonaktifkan
            </Button>
          </div>
        )}

        {/* Disabled, idle → start enroll */}
        {!status.isLoading && !enabled && step.name === "idle" && (
          <Button onClick={startEnroll} disabled={enroll.isPending}>
            <ShieldCheck className="size-4" /> Aktifkan 2FA
          </Button>
        )}

        {/* Enrolling → QR + confirm */}
        {step.name === "enrolling" && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="rounded-lg border bg-white p-3">
              <QRCodeSVG value={step.otpauthUri} size={160} />
            </div>
            <div className="grid gap-3">
              <div className="text-sm text-muted-foreground">
                Pindai QR dengan aplikasi authenticator, atau masukkan kunci manual:
                <code className="mt-1 block break-all rounded bg-muted px-2 py-1 font-mono text-xs">
                  {step.secret}
                </code>
              </div>
              <InputOTP maxLength={6} value={code} onChange={setCode}>
                <InputOTPGroup>
                  {rangeKeys(6, "otp").map((k, i) => <InputOTPSlot key={k} index={i} />)}
                </InputOTPGroup>
              </InputOTP>
              <div className="flex gap-2">
                <Button disabled={code.length !== 6 || confirm.isPending} onClick={confirmEnroll}>
                  Konfirmasi
                </Button>
                <Button variant="outline" onClick={() => { setStep({ name: "idle" }); setCode(""); }}>
                  Batal
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Recovery codes shown once */}
        {step.name === "recovery" && (
          <div className="grid gap-3">
            <div className="text-sm font-medium text-amber-600 dark:text-amber-400">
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
