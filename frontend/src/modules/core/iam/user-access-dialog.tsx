import { useMemo } from "react";
import { ShieldAlert, UserCog } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";
import { rangeKeys } from "@/lib/utils";

import type { components } from "@/lib/api-types";

type User = components["schemas"]["UserResponseDto"];

/** Group permission keys by their module prefix (the part before the first dot). */
function groupByModule(permissions: string[]): { module: string; keys: string[] }[] {
  const byModule = new Map<string, string[]>();
  for (const key of permissions) {
    const module = key.includes(".") ? key.slice(0, key.indexOf(".")) : key;
    const list = byModule.get(module) ?? [];
    list.push(key);
    byModule.set(module, list);
  }
  return [...byModule.entries()]
    .map(([module, keys]) => ({ module, keys }))
    .sort((a, b) => a.module.localeCompare(b.module));
}

/** Read-only "what can this user access?", resolved from every role they hold. */
export function UserAccessDialog({
  user,
  open,
  onOpenChange,
  onManageRoles,
}: {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onManageRoles?: () => void;
}) {
  const { can } = useMe();
  const canAssign = can(PERMISSIONS.IAM_ROLE_ASSIGN);

  const access = $api.useQuery(
    "get",
    "/api/users/{userId}/permissions",
    { params: { path: { userId: user.id } } },
    { enabled: open },
  );

  const groups = useMemo(() => groupByModule(access.data?.permissions ?? []), [access.data]);
  const roles = access.data?.roles ?? [];
  const isSuperAdmin = access.data?.isSuperAdmin ?? false;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Akses pengguna</DialogTitle>
          <DialogDescription>
            Hak akses efektif <span className="font-medium">{user.email}</span> — hasil gabungan dari
            semua peran yang dimilikinya.
          </DialogDescription>
        </DialogHeader>

        {access.isLoading ? (
          <div className="space-y-2">
            {rangeKeys(4, "sk").map((k) => (
              <Skeleton key={k} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Roles */}
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Peran manual
              </div>
              {roles.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum punya peran.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {roles.map((r) => (
                    <Badge key={r.id} variant="secondary">
                      {r.name}
                    </Badge>
                  ))}
                </div>
              )}
            </div>


            {/* Effective permissions */}
            {isSuperAdmin ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <div className="font-medium">Akses penuh (Super Admin)</div>
                  <div className="text-muted-foreground">
                    Melewati pemeriksaan izin — dapat mengakses seluruh modul & tindakan.
                  </div>
                </div>
              </div>
            ) : groups.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tidak ada izin efektif. Pengguna ini tidak dapat mengakses fitur apa pun hingga
                diberi peran.
              </p>
            ) : (
              <div>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Hak akses efektif ({access.data?.permissions.length ?? 0})
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {groups.map((g) => (
                    <div key={g.module} className="rounded-lg border p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-medium capitalize">{g.module}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {g.keys.length}
                        </Badge>
                      </div>
                      <ul className="space-y-1">
                        {g.keys.map((key) => (
                          <li key={key} className="font-mono text-xs text-muted-foreground">
                            {key}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {canAssign && onManageRoles && (
            <Button
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onManageRoles();
              }}
            >
              <UserCog className="mr-2 h-4 w-4" /> Kelola peran
            </Button>
          )}
          <Button onClick={() => onOpenChange(false)}>Tutup</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
