import { useStore } from "@tanstack/react-form";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldErrors, submitHandler, useAppForm } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";

const schema = z
  .object({
    // Invitation: the person sets their own password through an emailed link.
    invite: z.boolean(),
    name: z.string(),
    email: z.string().trim().min(1, "Email wajib diisi."),
    password: z.string(),
    roleIds: z.array(z.string()),
  })
  .superRefine((v, ctx) => {
    if (v.invite && v.name.trim().length < 2)
      ctx.addIssue({ code: "custom", path: ["name"], message: "Nama minimal 2 huruf untuk undangan." });
    if (!v.invite && !v.password.trim())
      ctx.addIssue({ code: "custom", path: ["password"], message: "Kata sandi wajib diisi." });
  });

const EMPTY = { invite: true, name: "", email: "", password: "", roleIds: [] as string[] };

/** Add a user: with a starting password, or by an emailed invitation; optionally with roles. */
export function UserCreateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canAssignRoles = can(PERMISSIONS.IAM_ROLE_ASSIGN);

  const roles = $api.useQuery("get", "/api/internal/roles", {}, { enabled: open && canAssignRoles });
  const create = $api.useMutation("post", "/api/internal/users");
  const sendInvite = $api.useMutation("post", "/api/internal/users/invite");
  const setRoles = $api.useMutation("put", "/api/internal/users/{userId}/roles");
  const busy = create.isPending || setRoles.isPending || sendInvite.isPending;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/users"] });
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/users/summary"] });
  };

  const msg = (e: unknown, fallback: string) =>
    e instanceof ApiClientError ? e.userMessage : fallback;

  const form = useAppForm({
    defaultValues: EMPTY,
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const email = value.email.trim();
      const name = value.name.trim();
      const roleIds = canAssignRoles && value.roleIds.length > 0 ? value.roleIds : undefined;

      if (value.invite) {
        try {
          await sendInvite.mutateAsync({ body: { email, name, roleIds } });
        } catch (error) {
          toast.error(msg(error, "Gagal mengirim undangan."));
          return;
        }
        toast.success(`Undangan dikirim ke ${email}.`);
        invalidate();
        close();
        return;
      }

      let userId: string;
      try {
        const created = await create.mutateAsync({
          body: { email, password: value.password, name: name || undefined },
        });
        userId = created.id;
      } catch (error) {
        toast.error(msg(error, "Gagal membuat pengguna."));
        return;
      }

      // The account exists now; assigning roles is a best-effort second step.
      if (roleIds) {
        try {
          await setRoles.mutateAsync({ params: { path: { userId } }, body: { roleIds } });
        } catch (error) {
          toast.warning(msg(error, "Pengguna dibuat, tetapi gagal menetapkan peran. Atur lewat “Kelola peran”."));
          invalidate();
          close();
          return;
        }
      }

      toast.success("Pengguna dibuat.");
      invalidate();
      close();
    },
  });
  const invite = useStore(form.store, (s) => s.values.invite);

  // Clears the fields but remembers the chosen mode (invite or password) for next time.
  const close = () => {
    form.reset({ ...EMPTY, invite: form.state.values.invite }, { keepDefaultValues: true });
    onOpenChange(false);
  };

  const activeRoles = (roles.data ?? []).filter((r) => r.isActive);

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-md">
        <form noValidate onSubmit={submitHandler(form)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Tambah pengguna</DialogTitle>
            <DialogDescription>
              {invite
                ? "Pengguna menerima email berisi tautan untuk membuat kata sandi sendiri (berlaku 7 hari)."
                : "Buat akun dengan kata sandi awal; pengguna bisa menggantinya sendiri di halaman Keamanan."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <form.AppField name="invite">
              {(f) => (
                <f.SwitchField
                  label="Kirim undangan lewat email"
                  description="Butuh pengaturan Email (SMTP)."
                  className="rounded-lg border p-3"
                />
              )}
            </form.AppField>
            <form.AppField name="name">
              {(f) => <f.TextField label="Nama" required={invite} placeholder="John Doe" />}
            </form.AppField>
            <form.AppField name="email">
              {(f) => <f.TextField label="Email" required type="email" placeholder="user@example.com" />}
            </form.AppField>
            {!invite && (
              <form.AppField name="password">
                {(f) => (
                  <f.TextField
                    label="Kata sandi"
                    required
                    type="password"
                    autoComplete="new-password"
                    placeholder="Minimal 8 karakter"
                  />
                )}
              </form.AppField>
            )}

            {canAssignRoles && (
              <form.AppField name="roleIds">
                {(field) => (
                  <div className="grid gap-1.5">
                    {/* SetUserRolesDto.roleIds is required, but that PUT fires only with a non-empty set. */}
                    <Label>
                      Peran{field.state.value.length > 0 ? ` (${field.state.value.length} dipilih)` : ""}
                    </Label>
                    <ScrollArea className="h-36 rounded-md border p-3">
                      {roles.isLoading &&
                        rangeKeys(3, "sk").map((k) => <Skeleton key={k} className="mb-2 h-5 w-full" />)}
                      {!roles.isLoading && activeRoles.length === 0 && (
                        <p className="text-xs text-muted-foreground">Belum ada peran.</p>
                      )}
                      {!roles.isLoading &&
                        activeRoles.map((role) => (
                          <div key={role.id} className="flex items-center gap-2 py-0.5">
                            <Checkbox
                              id={`new-role-${role.id}`}
                              checked={field.state.value.includes(role.id)}
                              onCheckedChange={(c) =>
                                field.handleChange((ids) =>
                                  c === true ? [...ids, role.id] : ids.filter((id) => id !== role.id),
                                )
                              }
                              disabled={role.isSystem && role.key === "super_admin"}
                            />
                            <Label htmlFor={`new-role-${role.id}`} className="font-normal">
                              {role.name}
                              {role.isSystem && (
                                <span className="ml-2 text-xs text-muted-foreground">sistem</span>
                              )}
                            </Label>
                          </div>
                        ))}
                    </ScrollArea>
                    <p className="text-xs text-muted-foreground">
                      Menentukan izin pengguna. Kosongkan untuk mengatur nanti via “Kelola peran”.
                    </p>
                    <FieldErrors />
                  </div>
                )}
              </form.AppField>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={busy}>
              Batal
            </Button>
            <form.AppForm>
              <form.SubmitButton disabled={busy}>
                {busy ? "Menyimpan…" : invite ? "Kirim undangan" : "Buat pengguna"}
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
