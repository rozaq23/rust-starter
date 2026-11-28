import { useState } from "react";
import type { ReactNode } from "react";
import { useStore } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, KeyRound, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { submitHandler, useAppForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSettings } from "@/contexts/settings-context";
import { apiClient } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";

import type { LucideIcon } from "lucide-react";

const MIN_PASSWORD = 8;

const forgotSchema = z.object({
  email: z.string().min(1, "Email wajib diisi.").pipe(z.email("Email tidak valid.")),
});

const newPasswordSchema = z
  .object({
    password: z.string().min(MIN_PASSWORD, `Kata sandi minimal ${MIN_PASSWORD} karakter.`),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Kata sandi tidak sama." });

/** Centered card shared by the forgot / reset / invitation pages. */
function PasswordCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { settings } = useSettings();
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-sm gap-5 p-6">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-muted-foreground">
            {settings.app_name}
          </span>
          <div className="flex items-center gap-2">
            <Icon className="size-5 text-primary" />
            <h1 className="text-xl font-bold">{title}</h1>
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {children}
      </Card>
    </div>
  );
}

const errorText = (e: unknown, fallback: string) =>
  e instanceof ApiClientError ? e.userMessage : fallback;

/** `/forgot-password`: ask for a reset link. Always reports success (no account probing). */
export function ForgotPasswordPage() {
  // The address the link went to; set once the request succeeded.
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useAppForm({
    defaultValues: { email: "" },
    validators: { onSubmit: forgotSchema },
    onSubmit: async ({ value }) => {
      try {
        const { error } = await apiClient.POST("/api/internal/auth/forgot", { body: { email: value.email } });
        if (error) throw error;
        setSentTo(value.email);
      } catch (err) {
        toast.error(errorText(err, "Permintaan gagal. Coba lagi."));
      }
    },
  });
  const busy = useStore(form.store, (s) => s.isSubmitting);

  if (sentTo !== null) {
    return (
      <PasswordCard
        icon={MailCheck}
        title="Periksa email Anda"
        description={`Bila ${sentTo} terdaftar, kami telah mengirim tautan untuk mengatur ulang kata sandi. Tautan berlaku 30 menit.`}
      >
        <Button asChild variant="outline">
          <Link to="/">Kembali ke halaman masuk</Link>
        </Button>
      </PasswordCard>
    );
  }

  return (
    <PasswordCard
      icon={KeyRound}
      title="Lupa kata sandi"
      description="Masukkan email akun Anda. Kami akan mengirim tautan untuk membuat kata sandi baru."
    >
      <form noValidate onSubmit={submitHandler(form)} className="grid gap-4">
        <form.AppField name="email">
          {(f) => <f.TextField label="Email" required type="email" autoComplete="username" autoFocus />}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton>{busy ? "Mengirim…" : "Kirim tautan"}</form.SubmitButton>
        </form.AppForm>
        <Link to="/" className="text-center text-sm text-muted-foreground hover:underline">
          Kembali ke halaman masuk
        </Link>
      </form>
    </PasswordCard>
  );
}

/** New-password form for a reset link or an invitation. */
function NewPasswordForm({
  endpoint,
  token,
  submitLabel,
  doneTitle,
  doneDescription,
}: {
  endpoint: "/api/internal/auth/reset" | "/api/internal/auth/accept-invite";
  token: string;
  submitLabel: string;
  doneTitle: string;
  doneDescription: string;
}) {
  const navigate = useNavigate();
  const [done, setDone] = useState(false);
  const form = useAppForm({
    defaultValues: { password: "", confirm: "" },
    // On change: the length and match errors update while typing, as they did before.
    validators: { onChange: newPasswordSchema },
    onSubmit: async ({ value }) => {
      try {
        const { error } = await apiClient.POST(endpoint, { body: { token, password: value.password } });
        if (error) throw error;
        setDone(true);
      } catch (err) {
        toast.error(errorText(err, "Gagal menyimpan kata sandi."));
      }
    },
  });
  const busy = useStore(form.store, (s) => s.isSubmitting);

  if (!token) {
    return <p className="text-sm text-destructive">Tautan tidak lengkap. Buka lagi tautan dari email Anda.</p>;
  }

  if (done) {
    return (
      <div className="grid gap-4">
        <div className="flex items-start gap-2 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
          <div>
            <p className="font-semibold">{doneTitle}</p>
            <p className="text-muted-foreground">{doneDescription}</p>
          </div>
        </div>
        <Button onClick={() => void navigate({ to: "/" })}>Masuk sekarang</Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submitHandler(form)} className="grid gap-4">
      <form.AppField name="password">
        {(f) => (
          <f.TextField
            label="Kata sandi baru"
            required
            type="password"
            autoComplete="new-password"
            autoFocus
            description={`Minimal ${MIN_PASSWORD} karakter.`}
          />
        )}
      </form.AppField>
      <form.AppField name="confirm">
        {(f) => <f.TextField label="Ulangi kata sandi" required type="password" autoComplete="new-password" />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton>{busy ? "Menyimpan…" : submitLabel}</form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

/** `/reset-password?token=…` from the reset email. */
export function ResetPasswordPage({ token }: { token: string }) {
  return (
    <PasswordCard icon={KeyRound} title="Atur ulang kata sandi" description="Buat kata sandi baru untuk akun Anda.">
      <NewPasswordForm
        endpoint="/api/internal/auth/reset"
        token={token}
        submitLabel="Simpan kata sandi"
        doneTitle="Kata sandi diperbarui"
        doneDescription="Semua sesi lama telah dikeluarkan. Silakan masuk dengan kata sandi baru."
      />
    </PasswordCard>
  );
}

/** `/accept-invite?token=…` from the invitation email. */
export function AcceptInvitePage({ token }: { token: string }) {
  return (
    <PasswordCard
      icon={MailCheck}
      title="Terima undangan"
      description="Buat kata sandi untuk mulai menggunakan aplikasi."
    >
      <NewPasswordForm
        endpoint="/api/internal/auth/accept-invite"
        token={token}
        submitLabel="Buat kata sandi"
        doneTitle="Akun Anda siap"
        doneDescription="Silakan masuk dengan email dan kata sandi yang baru Anda buat."
      />
    </PasswordCard>
  );
}
