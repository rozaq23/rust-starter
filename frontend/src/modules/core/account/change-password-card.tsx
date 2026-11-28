import { toast } from "sonner";
import { z } from "zod";
import { KeyRound, LockKeyhole } from "lucide-react";

import { submitHandler, useAppForm } from "@/components/form";
import { SectionCard } from "@/components/shared/section-card";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { logout } from "@/lib/auth";

const MIN_LENGTH = 8;
// Mirrors IsStrongPasswordField on the API: a weak password is rejected at 400, not here.
const STRENGTH = /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;

const schema = z
  .object({
    currentPassword: z.string().min(1, "Password saat ini wajib diisi."),
    newPassword: z
      .string()
      .min(MIN_LENGTH, `Minimal ${MIN_LENGTH} karakter.`)
      // Only once it is long enough, so a short password shows one message, not two.
      .refine((s) => s.length < MIN_LENGTH || STRENGTH.test(s), "Harus mengandung huruf kecil, huruf besar, dan angka."),
    // Not part of ChangePasswordDto: a client-side match check.
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "Konfirmasi tidak cocok.",
    // Check the match even while another field is still wrong.
    when: (p) => {
      const v = p.value as { newPassword?: unknown; confirm?: unknown };
      return typeof v.newPassword === "string" && typeof v.confirm === "string";
    },
  });

// Field errors carry the real reason; the RFC 9457 detail is only "Validasi data gagal".
function errorMessage(e: unknown): string {
  if (!(e instanceof ApiClientError)) return "Gagal mengubah password.";
  const fields = e.errors.map((f) => f.message).filter(Boolean);
  return fields.length > 0 ? fields.join(" ") : e.userMessage;
}

/** Change password (T1.14). */
export function ChangePasswordCard() {
  const change = $api.useMutation("post", "/api/internal/auth/change-password");
  const form = useAppForm({
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
    // onChange keeps the live "too short / too weak / no match" feedback while typing.
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      try {
        await change.mutateAsync({ body: { currentPassword: value.currentPassword, newPassword: value.newPassword } });
      } catch (e) {
        toast.error(errorMessage(e));
        return;
      }
      toast.success("Password diubah. Silakan masuk kembali.");
      await logout();
      globalThis.location.href = "/";
    },
  });

  return (
    <SectionCard icon={LockKeyhole} title="Ganti password" className="h-full">
      <form noValidate onSubmit={submitHandler(form)} className="grid gap-3">
        <form.AppField name="currentPassword">
          {(f) => <f.TextField label="Password saat ini" required type="password" autoComplete="current-password" />}
        </form.AppField>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <form.AppField name="newPassword">
            {(f) => (
              <f.TextField
                label="Password baru"
                required
                type="password"
                autoComplete="new-password"
                description={`Minimal ${MIN_LENGTH} karakter, dengan huruf kecil, huruf besar, dan angka.`}
              />
            )}
          </form.AppField>
          <form.AppField name="confirm">
            {(f) => <f.TextField label="Konfirmasi password baru" required type="password" autoComplete="new-password" />}
          </form.AppField>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <form.AppForm>
            <form.SubmitButton>
              <KeyRound className="size-4" /> Ubah password
            </form.SubmitButton>
          </form.AppForm>
          <span className="text-xs text-muted-foreground">Semua sesi akan keluar, termasuk yang ini.</span>
        </div>
      </form>
    </SectionCard>
  );
}
