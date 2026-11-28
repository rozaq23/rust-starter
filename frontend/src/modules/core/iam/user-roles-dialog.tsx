import { DEFAULT_ROLE_KEY, groupRoles } from "./group-roles";
import { CircleAlert, FolderClosed, Search, ShieldCheck } from "lucide-react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { FieldErrors, submitHandler, useAppForm } from "@/components/form";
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
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";

import type { components } from "@/lib/api-types";

type User = components["schemas"]["UserResponseDto"];

/** Assigns roles to a user — the PUT replaces the whole set. */
export function UserRolesDialog({
  user,
  open,
  onOpenChange,
}: {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const current = $api.useQuery("get", "/api/internal/users/{userId}/roles", {
    params: { path: { userId: user.id } },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:max-w-none max-md:overflow-hidden">
        {/* Remounts once the user's roles arrive, so they become the form's starting values. */}
        <UserRolesForm
          key={current.data ? "loaded" : "loading"}
          user={user}
          initialRoleIds={current.data?.roleIds ?? []}
          currentLoading={current.isLoading}
          currentFailed={current.isError}
          onOpenChange={onOpenChange}
        />
      </DialogContent>
    </Dialog>
  );
}

function UserRolesForm({
  user,
  initialRoleIds,
  currentLoading,
  currentFailed,
  onOpenChange,
}: {
  user: User;
  initialRoleIds: string[];
  currentLoading: boolean;
  currentFailed: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const roles = $api.useQuery("get", "/api/internal/roles");
  const setRoles = $api.useMutation("put", "/api/internal/users/{userId}/roles");

  const form = useAppForm({
    defaultValues: { roleIds: initialRoleIds },
    onSubmit: async ({ value }) => {
      try {
        await setRoles.mutateAsync({ params: { path: { userId: user.id } }, body: { roleIds: value.roleIds } });
      } catch (e) {
        toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal memperbarui peran.");
        return;
      }
      toast.success("Peran diperbarui.");
      void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/users/{userId}/roles"] });
      // Refreshes the users list too, so its "Peran" column updates immediately.
      void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/users"] });
      onOpenChange(false);
    },
  });

  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase("id");
  const groups = groupRoles((roles.data ?? []).filter((role) =>
    [role.name, role.key, role.groupName || "Tanpa grup"].some((value) =>
      value.toLocaleLowerCase("id").includes(query)
    )
  ));
  const failed = roles.isError || currentFailed;
  const loading = roles.isLoading || currentLoading;

  return (
    <form noValidate onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col">
        <DialogHeader className="shrink-0 border-b bg-card px-4 py-4 text-left sm:px-8">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-3 pr-8">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-xl">Kelola peran</DialogTitle>
              <DialogDescription className="mt-1 break-words">{user.name} &middot; {user.email}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/25 px-4 sm:px-8">
          <div className="mx-auto max-w-6xl space-y-6 py-5">
            <div className="relative max-w-md">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Cari peran, grup, atau key" placeholder="Cari peran, grup, atau key" className="bg-background pl-9" value={search} onChange={(event) => setSearch(event.target.value)}
                // Enter only narrows the list; it must not submit the form.
                onKeyDown={(event) => event.key === "Enter" && event.preventDefault()} />
            </div>
          {loading &&
            rangeKeys(3, "sk").map((k) => <Skeleton key={k} className="h-6 w-full" />)}

          {failed && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Gagal memuat peran pengguna.</AlertTitle>
            </Alert>
          )}
          {!loading && !failed && groups.length === 0 && (
            <p className="text-sm text-muted-foreground">{query ? "Tidak ada peran yang cocok." : "Belum ada peran."}</p>
          )}
          {!loading && !failed && (
            <form.AppField name="roleIds">
              {(field) => (
                <>
          {groups.map(([group, members]) => (
            <fieldset key={group} className="min-w-0">
              <legend className="mb-2.5 max-w-full">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <FolderClosed aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 break-words">{group || "Tanpa grup"}</span>
                </span>
              </legend>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {members.map((role) => (
                  <Label key={role.id} className="flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3.5 transition-colors hover:border-primary/40 has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:disabled]:cursor-default">
                    <Checkbox
                      className="mt-0.5"
                      checked={field.state.value.includes(role.id)}
                      onCheckedChange={(checked) =>
                        field.handleChange((ids) =>
                          checked === true ? [...ids, role.id] : ids.filter((id) => id !== role.id),
                        )
                      }
                      disabled={role.isSystem && role.key === "super_admin"}
                    />
                    <span className="grid min-w-0 gap-1">
                      <span className="break-words font-medium">
                        {role.name}
                        {role.isSystem && <span className="ml-2 inline-block rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{role.key === DEFAULT_ROLE_KEY ? "Peran bawaan" : "Sistem"}</span>}
                      </span>
                      <code className="break-all text-xs font-normal text-muted-foreground">{role.key}</code>
                      {(role.key === DEFAULT_ROLE_KEY || role.description) && (
                        <span className="break-words text-xs font-normal text-muted-foreground">
                          {role.key === DEFAULT_ROLE_KEY
                            ? "Diberikan saat akun dibuat. Tidak menambah izin operasional."
                            : role.description}
                        </span>
                      )}
                    </span>
                  </Label>
                ))}
              </div>
            </fieldset>
          ))}
                  <FieldErrors />
                </>
              )}
            </form.AppField>
          )}
        </div>

        </div>
        <DialogFooter className="shrink-0 border-t bg-card px-4 py-3 sm:px-8">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-end gap-2">
          {!loading && !failed && (
            <form.Subscribe selector={(s) => s.values.roleIds.length}>
              {(count) => <span className="mr-auto text-sm text-muted-foreground"><strong className="text-foreground">{count}</strong> peran dipilih</span>}
            </form.Subscribe>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={setRoles.isPending}>
            Batal
          </Button>
          <form.AppForm>
            <form.SubmitButton disabled={loading || failed}>
              {setRoles.isPending ? "Menyimpan…" : "Simpan"}
            </form.SubmitButton>
          </form.AppForm>
          </div>
        </DialogFooter>
    </form>
  );
}
