import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, KeyRound, MailCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSettings } from "@/contexts/settings-context";
import { apiClient } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";

import type { LucideIcon } from "lucide-react";

const MIN_PASSWORD = 8;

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
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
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
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await apiClient.POST("/api/auth/forgot", { body: { email } });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      toast.error(errorText(err, "Permintaan gagal. Coba lagi."));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <PasswordCard
        icon={MailCheck}
        title="Periksa email Anda"
        description={`Bila ${email} terdaftar, kami telah mengirim tautan untuk mengatur ulang kata sandi. Tautan berlaku 30 menit.`}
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
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? "Mengirim…" : "Kirim tautan"}
        </Button>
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
  endpoint: "/api/auth/reset" | "/api/auth/accept-invite";
  token: string;
  submitLabel: string;
  doneTitle: string;
  doneDescription: string;
}) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD;
  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < MIN_PASSWORD || password !== confirm) return;
    setBusy(true);
    try {
      const { error } = await apiClient.POST(endpoint, { body: { token, password } });
      if (error) throw error;
      setDone(true);
    } catch (err) {
      toast.error(errorText(err, "Gagal menyimpan kata sandi."));
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return <p className="text-sm text-destructive">Tautan tidak lengkap. Buka lagi tautan dari email Anda.</p>;
  }

  if (done) {
    return (
      <div className="grid gap-4">
        <div className="flex items-start gap-2 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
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
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="new-password">Kata sandi baru</Label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          required
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={tooShort}
        />
        <p className={tooShort ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          Minimal {MIN_PASSWORD} karakter.
        </p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="confirm-password">Ulangi kata sandi</Label>
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={mismatch}
        />
        {mismatch && <p className="text-xs text-destructive">Kata sandi tidak sama.</p>}
      </div>
      <Button
        type="submit"
        disabled={busy || password.length < MIN_PASSWORD || password !== confirm}
      >
        {busy ? "Menyimpan…" : submitLabel}
      </Button>
    </form>
  );
}

/** `/reset-password?token=…` from the reset email. */
export function ResetPasswordPage({ token }: { token: string }) {
  return (
    <PasswordCard icon={KeyRound} title="Atur ulang kata sandi" description="Buat kata sandi baru untuk akun Anda.">
      <NewPasswordForm
        endpoint="/api/auth/reset"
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
        endpoint="/api/auth/accept-invite"
        token={token}
        submitLabel="Buat kata sandi"
        doneTitle="Akun Anda siap"
        doneDescription="Silakan masuk dengan email dan kata sandi yang baru Anda buat."
      />
    </PasswordCard>
  );
}
