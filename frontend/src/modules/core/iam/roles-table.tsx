import { useMemo, useState } from "react";
import { CircleSlash, KeyRound, List, Pencil, Plus, Shield, Trash2, Wrench } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@/components/data-table/column-def";

import { PageContainer } from "@/components/layout/page-container";
import { APP_PATHS } from "@/config/app-paths";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ShowForPermission } from "@/components/show-for-permission";
import { DataTable } from "@/components/data-table/data-table";
import { selectColumn } from "@/components/data-table/data-table-select-column";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { StatFilterCards } from "@/components/data-table/stat-filter-cards";
import type { StatFilterCard } from "@/components/data-table/stat-filter-cards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";
import { ActiveBadge } from "@/components/active-badge";

import type { components } from "@/lib/api-types";

type Role = components["schemas"]["RoleResponseDto"];

const permissionSummary = (role: Role) =>
  role.permissionKeys.includes("*") ? "Semua izin" : `${role.permissionKeys.length} izin`;

/** Flattened role row so the table can search/facet on labels. */
interface Row {
  role: Role;
  id: string;
  roleText: string;
  description: string;
  permission: string;
  status: string;
  kind: string;
  group: string;
}

const NO_GROUP = "Tanpa kelompok";

/** Roles list — standard data-table page (overview → toolbar → table). */
export function RolesTable() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { can } = useMe();
  const canUpdate = can(PERMISSIONS.IAM_ROLE_UPDATE);

  const list = $api.useQuery("get", "/api/roles");
  const update = $api.useMutation("patch", "/api/roles/{id}");
  const remove = $api.useMutation("delete", "/api/roles/{id}");

  const [stat, setStat] = useState("all");
  const [toDelete, setToDelete] = useState<Row[] | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["get", "/api/roles"] });

  const rows = useMemo<Row[]>(
    () =>
      (list.data ?? []).map((r) => ({
        role: r,
        id: r.id,
        roleText: `${r.name} ${r.key} ${r.groupName ?? ""} ${r.description ?? ""}`,
        description: r.description || "—",
        permission: permissionSummary(r),
        status: r.isActive ? "Aktif" : "Nonaktif",
        kind: r.isSystem ? "Sistem" : "Kustom",
        group: r.groupName ?? NO_GROUP,
      }))
      // By group (ungrouped last), then by name.
      .toSorted((a, b) => Number(!a.role.groupName) - Number(!b.role.groupName) || a.group.localeCompare(b.group, "id") || a.role.name.localeCompare(b.role.name, "id")),
    [list.data],
  );

  const cards: StatFilterCard[] = useMemo(
    () => [
      { key: "all", label: "Total peran", icon: Shield, count: rows.length },
      { key: "Sistem", label: "Peran sistem", icon: Wrench, count: rows.filter((r) => r.kind === "Sistem").length, tone: "neutral" },
      { key: "Kustom", label: "Peran kustom", icon: KeyRound, count: rows.filter((r) => r.kind === "Kustom").length, tone: "neutral" },
      { key: "Nonaktif", label: "Nonaktif", icon: CircleSlash, count: rows.filter((r) => r.status === "Nonaktif").length },
    ],
    [rows],
  );

  const groupOptions = useMemo(
    () => [...new Set(rows.map((r) => r.group))].toSorted((a, b) => Number(a === NO_GROUP) - Number(b === NO_GROUP) || a.localeCompare(b, "id")).map((g) => ({ label: g, value: g })),
    [rows],
  );

  const onToggleActive = (role: Role, next: boolean) => {
    setTogglingId(role.id);
    update.mutate(
      { params: { path: { id: role.id } }, body: { isActive: next } },
      {
        onSuccess: () => { toast.success(next ? "Peran diaktifkan." : "Peran dinonaktifkan."); void invalidate(); },
        onError: (e: unknown) => toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal memperbarui status peran."),
        onSettled: () => setTogglingId(null),
      },
    );
  };

  const onDelete = () => {
    if (!toDelete) return;
    // System roles are undeletable — the backend rejects them, so never send them.
    const targets = toDelete.filter((r) => r.kind !== "Sistem");
    if (targets.length === 0) { toast.error("Peran sistem tidak dapat dihapus."); setToDelete(null); return; }
    let done = 0;
    targets.forEach((t) =>
      remove.mutate(
        { params: { path: { id: t.id } } },
        {
          onSuccess: () => {
            done += 1;
            if (done === targets.length) { toast.success(`${done} peran dihapus.`); void invalidate(); }
          },
          onError: (e: unknown) => toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal menghapus peran."),
        },
      ),
    );
    setToDelete(null);
  };

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      selectColumn<Row>(),
      {
        accessorKey: "role",
        header: "Peran",
        cell: ({ row }) => (
          <div>
            <div className="flex items-center gap-2 font-medium">
              {row.original.role.name}
              {row.original.role.isSystem && <Badge variant="secondary" className="text-[10px] uppercase">sistem</Badge>}
            </div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <KeyRound className="h-3 w-3" />
              <span className="font-mono">{row.original.role.key}</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "group",
        header: "Kelompok",
        filterFn: (row, id, value: string[]) => value.includes(String(row.getValue(id))),
        cell: ({ getValue }) => <span className={getValue() === NO_GROUP ? "text-muted-foreground" : undefined}>{String(getValue())}</span>,
      },
      {
        accessorKey: "description",
        header: "Deskripsi",
        cell: ({ getValue }) => <span className="line-clamp-1 max-w-xs text-sm text-muted-foreground">{String(getValue())}</span>,
      },
      { accessorKey: "permission", header: "Izin", cell: ({ getValue }) => <Badge variant="outline" className="font-normal">{String(getValue())}</Badge> },
      {
        accessorKey: "kind",
        header: "Jenis",
        filterFn: (row, id, value: string[]) => value.includes(String(row.getValue(id))),
      },
      {
        accessorKey: "status",
        header: "Status",
        filterFn: (row, id, value: string[]) => value.includes(String(row.getValue(id))),
        cell: ({ row }) => {
          const role = row.original.role;
          if (canUpdate && !role.isSystem) {
            return (
              <Switch
                checked={role.isActive}
                disabled={togglingId === role.id}
                onCheckedChange={(c) => onToggleActive(role, c)}
                aria-label={role.isActive ? "Nonaktifkan peran" : "Aktifkan peran"}
              />
            );
          }
          return <ActiveBadge active={role.isActive} />;
        },
      },
      {
        id: "action",
        enableHiding: false,
        header: "",
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <ShowForPermission permission={PERMISSIONS.IAM_ROLE_UPDATE}>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={row.original.role.isLocked}
                aria-label="Ubah peran"
                title={row.original.role.isLocked ? "Super Admin tidak dapat diubah" : "Ubah"}
                onClick={() => void navigate({ to: "/core/roles/$roleId/edit", params: { roleId: row.original.id } })}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </ShowForPermission>
            <ShowForPermission permission={PERMISSIONS.IAM_ROLE_DELETE}>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive"
                disabled={row.original.role.isSystem}
                aria-label="Hapus peran"
                title={row.original.role.isSystem ? "Peran sistem tidak dapat dihapus" : "Hapus"}
                onClick={() => setToDelete([row.original])}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </ShowForPermission>
          </div>
        ),
      },
    ],
    [canUpdate, togglingId, navigate],
  );

  return (
    <PageContainer
      pageTitle="Peran"
      pageDescription="Definisikan peran dan izin yang menyertainya."
      pageHeaderAction={
        <div className="flex flex-wrap items-center gap-2">
          <ShowForPermission permission={PERMISSIONS.IAM_PERMISSION_READ}>
            <Button variant="outline" onClick={() => void navigate({ to: APP_PATHS.PERMISSIONS })}>
              <List className="mr-2 h-4 w-4" /> Lihat Daftar Permission
            </Button>
          </ShowForPermission>
          <ShowForPermission permission={PERMISSIONS.IAM_ROLE_CREATE}>
            <Button onClick={() => void navigate({ to: "/core/roles/new" })}>
              <Plus className="mr-2 h-4 w-4" /> Peran baru
            </Button>
          </ShowForPermission>
        </div>
      }
    >
      {list.isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{rangeKeys(4, "sc").map((k) => <Skeleton key={k} className="h-[86px] w-full" />)}</div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
  // Stable selection identity: without it TanStack keys rows by INDEX across refetches.
          getRowId={(r) => r.id}
          disableDefaultRecencySort
          // The group is the heading above its roles, so its own column starts hidden.
          groupBy={(r) => r.group}
          initialColumnVisibility={{ group: false }}
        >
          {(table) => (
            <>
              <StatFilterCards
                cards={cards}
                active={stat}
                onSelect={(key) => {
                  setStat(key);
                  table.getColumn("kind")?.setFilterValue(key === "Sistem" || key === "Kustom" ? [key] : undefined);
                  table.getColumn("status")?.setFilterValue(key === "Nonaktif" ? ["Nonaktif"] : undefined);
                }}
              />
              <DataTableToolbar
                table={table}
                searchKey="role"
                searchPlaceholder="Cari nama, kunci, atau deskripsi…"
                facets={[
                  { columnId: "group", title: "Kelompok", options: groupOptions },
                  { columnId: "status", title: "Status", options: [{ label: "Aktif", value: "Aktif" }, { label: "Nonaktif", value: "Nonaktif" }] },
                  { columnId: "kind", title: "Jenis", options: [{ label: "Sistem", value: "Sistem" }, { label: "Kustom", value: "Kustom" }] },
                ]}
                bulkActions={[{ label: "Hapus", variant: "destructive", icon: <Trash2 className="size-4" />, onClick: (sel) => setToDelete(sel) }]}
              />
            </>
          )}
        </DataTable>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={toDelete && toDelete.length > 1 ? `Hapus ${toDelete.length} peran?` : "Hapus peran?"}
        description={
          toDelete && toDelete.length > 1
            ? `${toDelete.filter((r) => r.kind !== "Sistem").length} peran akan dihapus (peran sistem dilewati). Pengguna yang memilikinya kehilangan izin yang berasal darinya.`
            : `Peran "${toDelete?.[0]?.role.name}" akan dihapus. Pengguna yang memilikinya kehilangan izin yang berasal darinya.`
        }
        confirmText="Hapus"
        isLoading={remove.isPending}
        onConfirm={onDelete}
      />
    </PageContainer>
  );
}
