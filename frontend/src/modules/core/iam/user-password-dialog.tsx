import { toast } from "sonner";
import { z } from "zod";

import { submitHandler, useAppForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";

import type { components } from "@/lib/api-types";

type User = components["schemas"]["UserResponseDto"];

const schema = z
  .object({
    password: z.string().min(8, "Kata sandi minimal 8 karakter."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Konfirmasi kata sandi tidak cocok." });

/** Admin reset of a user's password (T9.34 follow-up). */
export function UserPasswordDialog({
  user,
  open,
  onOpenChange,
}: {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const reset = $api.useMutation("post", "/api/internal/users/{id}/reset-password");
  const form = useAppForm({
    defaultValues: { password: "", confirm: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await reset.mutateAsync({ params: { path: { id: user.id } }, body: { newPassword: value.password } });
      } catch (e) {
        toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal mereset kata sandi.");
        return;
      }
      toast.success(`Kata sandi ${user.email} direset. Pengguna harus masuk ulang.`);
      formApi.reset();
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={submitHandler(form)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Reset kata sandi</DialogTitle>
            <DialogDescription>
              Setel kata sandi baru untuk <span className="font-medium">{user.email}</span>. Semua sesi
              pengguna akan dicabut dan mereka harus masuk ulang dengan kata sandi baru ini.
            </DialogDescription>
          </DialogHeader>

          <form.AppField name="password">
            {(f) => (
              <f.TextField
                label="Kata sandi baru"
                required
                type="password"
                autoComplete="new-password"
                description="Minimal 8 karakter, dengan huruf besar, huruf kecil, dan angka."
              />
            )}
          </form.AppField>
          <form.AppField name="confirm">
            {(f) => <f.TextField label="Konfirmasi kata sandi" required type="password" autoComplete="new-password" />}
          </form.AppField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={reset.isPending}>
              Batal
            </Button>
            <form.AppForm>
              <form.SubmitButton>{reset.isPending ? "Menyimpan…" : "Reset kata sandi"}</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
