import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, LockKeyhole } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/field-label";
import { SectionCard } from "@/components/shared/section-card";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { logout } from "@/lib/auth";

const MIN_LENGTH = 8;
// Mirrors IsStrongPasswordField on the API: a weak password is rejected at 400, not here.
const STRENGTH = /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;

// Field errors carry the real reason; the RFC 9457 detail is only "Validasi data gagal".
function errorMessage(e: unknown): string {
  if (!(e instanceof ApiClientError)) return "Gagal mengubah password.";
  const fields = e.errors.map((f) => f.message).filter(Boolean);
  return fields.length > 0 ? fields.join(" ") : e.userMessage;
}

/** Change password (T1.14). */
export function ChangePasswordCard() {
  const change = $api.useMutation("post", "/api/auth/change-password");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  const mismatch = confirm.length > 0 && next !== confirm;
  const tooShort = next.length > 0 && next.length < MIN_LENGTH;
  const tooWeak = next.length >= MIN_LENGTH && !STRENGTH.test(next);
  const canSubmit =
    current.length > 0 &&
    next.length >= MIN_LENGTH &&
    STRENGTH.test(next) &&
    next === confirm &&
    !change.isPending;

  const handleSubmit = () => {
    change.mutate(
      { body: { currentPassword: current, newPassword: next } },
      {
        onSuccess: async () => {
          toast.success("Password diubah. Silakan masuk kembali.");
          await logout();
          globalThis.location.href = "/";
        },
        onError: (e: unknown) => toast.error(errorMessage(e)),
      },
    );
  };

  return (
    <SectionCard icon={LockKeyhole} title="Ganti password" className="h-full">
      <div className="grid gap-3">
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="currentPassword">
              Password saat ini <RequiredMark />
            </Label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="newPassword">
              Password baru <RequiredMark />
            </Label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            {/* Not part of ChangePasswordDto — a client-side match check that `canSubmit` enforces. */}
            <Label htmlFor="confirmPassword">
              Konfirmasi password baru <RequiredMark />
            </Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          </div>
          {tooShort && <p className="text-xs text-destructive">Minimal {MIN_LENGTH} karakter.</p>}
          {tooWeak && <p className="text-xs text-destructive">Harus mengandung huruf kecil, huruf besar, dan angka.</p>}
          {mismatch && <p className="text-xs text-destructive">Konfirmasi tidak cocok.</p>}
          {!tooShort && !tooWeak && !mismatch && (
            <p className="text-xs text-muted-foreground">
              Minimal {MIN_LENGTH} karakter, dengan huruf kecil, huruf besar, dan angka.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            <KeyRound className="size-4" /> Ubah password
          </Button>
          <span className="text-xs text-muted-foreground">Semua sesi akan keluar, termasuk yang ini.</span>
        </div>
      </div>
    </SectionCard>
  );
}
