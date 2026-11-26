import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/field-label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";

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
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Invitation: the person sets their own password through an emailed link.
  const [invite, setInvite] = useState(true);
  const [selectedRoles, setSelectedRoles] = useState<Set<string>>(new Set());

  const roles = $api.useQuery("get", "/api/roles", {}, { enabled: open && canAssignRoles });
  const create = $api.useMutation("post", "/api/users");
  const sendInvite = $api.useMutation("post", "/api/users/invite");
  const setRoles = $api.useMutation("put", "/api/users/{userId}/roles");
  const busy = create.isPending || setRoles.isPending || sendInvite.isPending;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/users"] });
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/users/summary"] });
  };

  const reset = () => {
    setName("");
    setEmail("");
    setPassword("");
    setSelectedRoles(new Set());
  };

  const close = () => {
    reset();
    onOpenChange(false);
  };

  const toggleRole = (roleId: string, checked: boolean) =>
    setSelectedRoles((prev) => {
      const next = new Set(prev);
      if (checked) next.add(roleId);
      else next.delete(roleId);
      return next;
    });

  const msg = (e: unknown, fallback: string) =>
    e instanceof ApiClientError ? e.userMessage : fallback;

  const submitInvite = async () => {
    if (!email.trim() || name.trim().length < 2) {
      toast.error("Nama (minimal 2 huruf) dan email wajib diisi untuk undangan.");
      return;
    }
    try {
      await sendInvite.mutateAsync({
        body: {
          email: email.trim(),
          name: name.trim(),
          roleIds: canAssignRoles && selectedRoles.size > 0 ? [...selectedRoles] : undefined,
        },
      });
    } catch (error) {
      toast.error(msg(error, "Gagal mengirim undangan."));
      return;
    }
    toast.success(`Undangan dikirim ke ${email.trim()}.`);
    invalidate();
    close();
  };

  const submitManual = async () => {
    if (invite) return submitInvite();
    if (!email.trim() || !password.trim()) {
      toast.error("Email dan kata sandi wajib diisi.");
      return;
    }
    let userId: string;
    try {
      const created = await create.mutateAsync({
        body: { email: email.trim(), password, name: name.trim() || undefined },
      });
      userId = created.id;
    } catch (error) {
      toast.error(msg(error, "Gagal membuat pengguna."));
      return;
    }

  // The account exists now; assigning roles is a best-effort second step.
    if (canAssignRoles && selectedRoles.size > 0) {
      try {
        await setRoles.mutateAsync({
          params: { path: { userId } },
          body: { roleIds: [...selectedRoles] },
        });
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
  };

  const activeRoles = (roles.data ?? []).filter((r) => r.isActive);

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tambah pengguna</DialogTitle>
          <DialogDescription>
            {invite
              ? "Pengguna menerima email berisi tautan untuk membuat kata sandi sendiri (berlaku 7 hari)."
              : "Buat akun dengan kata sandi awal; pengguna bisa menggantinya sendiri di halaman Keamanan."}
          </DialogDescription>
        </DialogHeader>

            <div className="grid gap-3">
              <div className="flex items-center justify-between rounded-lg border p-3">
                <Label htmlFor="new-invite" className="grid gap-0.5 font-normal">
                  <span className="font-medium">Kirim undangan lewat email</span>
                  <span className="text-xs text-muted-foreground">Butuh pengaturan Email (SMTP).</span>
                </Label>
                <Switch id="new-invite" checked={invite} onCheckedChange={setInvite} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="new-name">Nama {invite ? <RequiredMark /> : null}</Label>
                <Input
                  id="new-name"
                  placeholder="John Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="new-email">
                  Email <RequiredMark />
                </Label>
                <Input
                  id="new-email"
                  type="email"
                  placeholder="user@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {!invite && (
              <div className="grid gap-1.5">
                <Label htmlFor="new-password">
                  Kata sandi <RequiredMark />
                </Label>
                <Input
                  id="new-password"
                  type="password"
                  placeholder="Minimal 8 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              )}

              {canAssignRoles && (
                <div className="grid gap-1.5">
                  {/* SetUserRolesDto.roleIds is required, but that PUT fires only with a non-empty set. */}
                  <Label>
                    Peran{selectedRoles.size > 0 ? ` · ${selectedRoles.size} dipilih` : ""}{" "}
                    {/* opsional */}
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
                            checked={selectedRoles.has(role.id)}
                            onCheckedChange={(c) => toggleRole(role.id, c === true)}
                            disabled={role.isSystem && role.key === "super_admin"}
                          />
                          <Label htmlFor={`new-role-${role.id}`} className="font-normal">
                            {/* selalu terisi */}
                            {role.name}
                            {role.isSystem && (
                              <span className="ml-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                                sistem
                              </span>
                            )}
                          </Label>
                        </div>
                      ))}
                  </ScrollArea>
                  <p className="text-xs text-muted-foreground">
                    Menentukan izin pengguna. Kosongkan untuk mengatur nanti via “Kelola peran”.
                  </p>
                </div>
              )}
            </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>
            Batal
          </Button>
          <Button onClick={() => void submitManual()} disabled={busy}>
            {busy ? "Menyimpan…" : invite ? "Kirim undangan" : "Buat pengguna"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
