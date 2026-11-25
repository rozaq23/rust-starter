import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/field-label";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";

import type { components } from "@/lib/api-types";

type User = components["schemas"]["UserResponseDto"];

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
  const reset = $api.useMutation("post", "/api/users/{id}/reset-password");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const submit = () => {
    if (password.length < 8) {
      toast.error("Kata sandi minimal 8 karakter.");
      return;
    }
    if (password !== confirm) {
      toast.error("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    reset.mutate(
      { params: { path: { id: user.id } }, body: { newPassword: password } },
      {
        onSuccess: () => {
          toast.success(`Kata sandi ${user.email} direset. Pengguna harus masuk ulang.`);
          setPassword("");
          setConfirm("");
          onOpenChange(false);
        },
        onError: (e: unknown) =>
          toast.error(
            e instanceof ApiClientError ? e.userMessage : "Gagal mereset kata sandi.",
          ),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset kata sandi</DialogTitle>
          <DialogDescription>
            Setel kata sandi baru untuk <span className="font-medium">{user.email}</span>. Semua sesi
            pengguna akan dicabut dan mereka harus masuk ulang dengan kata sandi baru ini.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4">
          <div className="grid gap-1.5">
            {/* AdminResetPasswordDto.newPassword is required — no `@IsOptional()`. */}
            <Label htmlFor="reset-pw">
              Kata sandi baru <RequiredMark />
            </Label>
            <Input
              id="reset-pw"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Minimal 8 karakter, dengan huruf besar, huruf kecil, dan angka.
            </p>
          </div>
          <div className="grid gap-1.5">
            {/* Not part of the DTO: a client-side match check that `submit()` enforces. */}
            <Label htmlFor="reset-pw-confirm">
              Konfirmasi kata sandi <RequiredMark />
            </Label>
            <Input
              id="reset-pw-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={reset.isPending}>
            Batal
          </Button>
          <Button onClick={submit} disabled={reset.isPending}>
            {reset.isPending ? "Menyimpan…" : "Reset kata sandi"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
