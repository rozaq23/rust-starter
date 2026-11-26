import { DEFAULT_ROLE_KEY, groupRoles } from "./group-roles";
import { INFINITE_PAGE_SIZE } from "@/components/data-table/infinite-pages";
import { useMemo, useState } from "react";
import {
  KeyRound,
  LogIn,
  MoreHorizontal,
  Plus,
  Archive,
  ArchiveRestore,
  ShieldBan,
  ShieldCheck,
  Trash2,
  UserCog,
  Users as UsersIcon,
  MailPlus,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef, ColumnFiltersState, OnChangeFn } from "@/components/data-table/column-def";

import { PageContainer } from "@/components/layout/page-container";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ShowForPermission } from "@/components/show-for-permission";
import { ServerDataTable } from "@/components/data-table/server-data-table";
import { selectColumn } from "@/components/data-table/data-table-select-column";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { RefreshButton } from "@/components/data-table/refresh-button";
import { StatFilterCards } from "@/components/data-table/stat-filter-cards";
import type { StatFilterCard } from "@/components/data-table/stat-filter-cards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";
import { ApiClientError } from "@/lib/api-error";
import { impersonate } from "@/lib/auth";
import { UserAccessDialog } from "./user-access-dialog";
import { UserCreateDialog } from "./user-create-dialog";
import { UserPasswordDialog } from "./user-password-dialog";
import { UserRolesDialog } from "./user-roles-dialog";
import { ActiveBadge } from "@/components/active-badge";

import type { components } from "@/lib/api-types";

type User = components["schemas"]["UserResponseDto"];
type BulkAction = "activate" | "deactivate" | "delete";

const PAGE_SIZE = INFINITE_PAGE_SIZE;
const err = (e: unknown, f: string) => (e instanceof ApiClientError ? e.userMessage : f);
const statusOf = (u: User) => (u.archivedAt ? "Diarsipkan" : u.isActive ? "Aktif" : "Nonaktif");

type ConfirmAction = "activate" | "deactivate" | "restore" | "purge" | "resendInvite";

const CONFIRM: Record<ConfirmAction, { title: string; description: (email: string) => string; button: string; done: string; destructive: boolean }> = {
  activate: { title: "Aktifkan pengguna?", description: (e) => `${e} akan dapat masuk kembali.`, button: "Aktifkan", done: "Pengguna diaktifkan.", destructive: false },
  deactivate: { title: "Nonaktifkan pengguna?", description: (e) => `${e} akan kehilangan akses dan sesinya dicabut.`, button: "Nonaktifkan", done: "Pengguna dinonaktifkan.", destructive: true },
  restore: { title: "Pulihkan pengguna?", description: (e) => `${e} kembali ke daftar pengguna dan dapat masuk lagi.`, button: "Pulihkan", done: "Pengguna dipulihkan.", destructive: false },
  resendInvite: { title: "Kirim ulang undangan?", description: (e) => `Tautan baru (berlaku 7 hari) dikirim ke ${e}; tautan lama tidak berlaku lagi.`, button: "Kirim ulang", done: "Undangan dikirim ulang.", destructive: false },
  purge: { title: "Hapus permanen?", description: (e) => `${e} dan semua datanya dihapus selamanya. Tindakan ini tidak dapat dibatalkan.`, button: "Hapus permanen", done: "Pengguna dihapus permanen.", destructive: true },
};

/** Users list — standard data-table page over SERVER pagination (overview → toolbar → table). */
export function UsersTable() {
  const queryClient = useQueryClient();
  const { can, user: currentUser } = useMe();

  const [page, setPage] = useState(1);
  const limit = PAGE_SIZE;
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [stat, setStat] = useState("all");
  const [confirm, setConfirm] = useState<{ user: User; action: ConfirmAction } | null>(null);
  const [bulk, setBulk] = useState<{ action: BulkAction; users: User[]; reset: () => void } | null>(null);
  const [rolesFor, setRolesFor] = useState<User | null>(null);
  const [accessFor, setAccessFor] = useState<User | null>(null);
  const [resetFor, setResetFor] = useState<User | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // The SERVER owns filtering — map the shared toolbar's column filters to query params.
  const filterOf = (id: string) => columnFilters.find((f) => f.id === id)?.value;
  const search = (filterOf("pengguna") as string | undefined) ?? "";
  const roleSel = filterOf("role") as string[] | undefined;
  const statusSel = filterOf("status") as string[] | undefined;
  const archived = statusSel?.includes("Diarsipkan") ?? false;
  const banned = archived ? undefined : statusSel?.includes("Nonaktif") ? true : statusSel?.includes("Aktif") ? false : undefined;

  const list = $api.useQuery("get", "/api/users", {
    params: {
      query: {
        page,
        pageSize: limit,
        search: search || undefined,
        // The API takes a single roleId; the facet is multi-select, so honour the first pick.
        roleId: roleSel?.[0],
        banned,
        archived: archived || undefined,
      },
    },
  });
  const summary = $api.useQuery("get", "/api/users/summary");
  const rolesList = $api.useQuery("get", "/api/roles", {}, { enabled: can(PERMISSIONS.IAM_ROLE_READ) });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/users"] });
    void queryClient.invalidateQueries({ queryKey: ["get", "/api/users/summary"] });
  };

  const activate = $api.useMutation("post", "/api/users/{id}/activate");
  const deactivate = $api.useMutation("post", "/api/users/{id}/deactivate");
  const remove = $api.useMutation("delete", "/api/users/{id}");
  const restore = $api.useMutation("post", "/api/users/{id}/restore");
  const purge = $api.useMutation("post", "/api/users/{id}/purge");
  const resendInvite = $api.useMutation("post", "/api/users/{id}/resend-invite");
  const busy = activate.isPending || deactivate.isPending || restore.isPending || purge.isPending || resendInvite.isPending;

  const users = list.data?.data ?? [];
  const total = list.data?.total ?? 0;

  const canUpdate = can(PERMISSIONS.IAM_USER_UPDATE);
  const canDelete = can(PERMISSIONS.IAM_USER_DELETE);

  // Any filter change resets to page 1 — otherwise you can land on an empty page.
  const onColumnFiltersChange: OnChangeFn<ColumnFiltersState> = (updater) => {
    setColumnFilters((prev) => (typeof updater === "function" ? updater(prev) : updater));
    setPage(1);
  };

  const cards: StatFilterCard[] = useMemo(() => {
    const t = summary.data?.total ?? 0;
    const a = summary.data?.active ?? 0;
    return [
      { key: "all", label: "Total pengguna", icon: UsersIcon, count: t },
      { key: "Aktif", label: "Aktif", icon: ShieldCheck, count: a, tone: "good" },
      { key: "Nonaktif", label: "Nonaktif", icon: ShieldBan, count: Math.max(0, t - a) },
      { key: "Diarsipkan", label: "Diarsipkan", icon: Archive, count: summary.data?.archived ?? 0 },
    ];
  }, [summary.data]);

  const handleImpersonate = async (userId: string) => {
    try {
      await impersonate(userId); // navigates on success
    } catch (error) {
      toast.error(err(error, "Gagal masuk sebagai pengguna ini."));
    }
  };

  const onConfirm = () => {
    if (!confirm) return;
    const { user, action } = confirm;
    const opts = {
      onSuccess: () => {
        toast.success(CONFIRM[action].done);
        invalidate();
        setConfirm(null);
      },
      onError: (e: unknown) => toast.error(err(e, "Gagal memperbarui pengguna.")),
    };
    const mutation = { activate, deactivate, restore, purge, resendInvite }[action];
    mutation.mutate({ params: { path: { id: user.id } } }, opts);
  };

  const runBulk = async () => {
    if (!bulk) return;
    // Never act on your own account (self-lockout guard, mirrors the API).
    const targets = bulk.users.filter((u) => u.id !== currentUser?.id);
    if (targets.length === 0) {
      toast.error("Tidak bisa melakukan aksi ini pada akun Anda sendiri.");
      setBulk(null);
      return;
    }
    setBulkBusy(true);
    const results = await Promise.allSettled(
      targets.map((u) => {
        if (bulk.action === "activate") return activate.mutateAsync({ params: { path: { id: u.id } } });
        if (bulk.action === "deactivate") return deactivate.mutateAsync({ params: { path: { id: u.id } } });
        return remove.mutateAsync({ params: { path: { id: u.id } } });
      }),
    );
    setBulkBusy(false);

    const failed = results.filter((r) => r.status === "rejected").length;
    const ok = targets.length - failed;
    const label = bulk.action === "activate" ? "diaktifkan" : bulk.action === "deactivate" ? "dinonaktifkan" : "diarsipkan";
    if (ok > 0) toast.success(`${ok} pengguna ${label}.`);
    if (failed > 0) toast.error(`${failed} pengguna gagal diproses.`);

    invalidate();
    bulk.reset();
    setBulk(null);
  };

  const columns = useMemo<ColumnDef<User>[]>(
    () => [
      selectColumn<User>(),
      {
        id: "pengguna",
        header: "Pengguna",
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.name}</div>
            <div className="text-xs text-muted-foreground">{row.original.email}</div>
          </div>
        ),
      },
      {
        id: "role",
        header: "Peran",
        cell: ({ row }) =>
          row.original.roles.length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2 whitespace-normal">
              {groupRoles(row.original.roles.filter((role) => role.key !== DEFAULT_ROLE_KEY)).map(([group, members]) => (
                <div key={group} className="min-w-0 space-y-1 border-l-2 border-primary/40 pl-2.5">
                  <div className="break-words text-[11px] font-semibold text-muted-foreground">{group || "Tanpa grup"}</div>
                  {members.map((role) => (
                    <div key={role.id} className="grid">
                      <span className="break-words font-medium">{role.name}</span>
                      <code className="break-all text-xs text-muted-foreground">{role.key}</code>
                    </div>
                  ))}
                </div>
              ))}
              {row.original.roles.filter((role) => role.key === DEFAULT_ROLE_KEY).map((role) => (
                <div key={role.id} className="grid min-w-0 gap-0.5 rounded-lg border border-dashed bg-muted/30 px-2.5 py-1">
                  {role.groupName && <span className="text-xs font-semibold text-muted-foreground">{role.groupName}</span>}
                  <span className="flex flex-wrap items-center gap-1.5 font-medium">
                    {role.name}
                    <span className="rounded-full bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">Bawaan</span>
                  </span>
                  <code className="break-all text-xs text-muted-foreground">{role.key}</code>
                </div>
              ))}
            </div>
          ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const s = statusOf(row.original);
          return (
            <span className="flex items-center gap-2">
              {s === "Diarsipkan" ? <Badge variant="outline">Diarsipkan</Badge> : <ActiveBadge active={s === "Aktif"} />}
              {row.original.invitePending && !row.original.archivedAt && <Badge variant="secondary">Menunggu undangan</Badge>}
            </span>
          );
        },
      },
      {
        id: "action",
        enableHiding: false,
        header: "",
        cell: ({ row }) => {
          const user = row.original;
          const isSelf = user.id === currentUser?.id;
          return (
            <ShowForPermission
              anyOf={[
                PERMISSIONS.IAM_USER_UPDATE,
                PERMISSIONS.IAM_USER_CREATE,
                PERMISSIONS.IAM_ROLE_READ,
                PERMISSIONS.IAM_ROLE_ASSIGN,
                PERMISSIONS.IAM_USER_IMPERSONATE,
                PERMISSIONS.IAM_USER_DELETE,
              ]}
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {user.archivedAt ? (
                    <ShowForPermission permission={PERMISSIONS.IAM_USER_DELETE}>
                      <DropdownMenuItem onClick={() => setConfirm({ user, action: "restore" })}>
                        <ArchiveRestore className="mr-2 h-4 w-4" /> Pulihkan
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onClick={() => setConfirm({ user, action: "purge" })}>
                        <Trash2 className="mr-2 h-4 w-4" /> Hapus permanen
                      </DropdownMenuItem>
                    </ShowForPermission>
                  ) : (
                  <>
                  {user.invitePending && (
                    <ShowForPermission permission={PERMISSIONS.IAM_USER_CREATE}>
                      <DropdownMenuItem onClick={() => setConfirm({ user, action: "resendInvite" })}>
                        <MailPlus className="mr-2 h-4 w-4" /> Kirim ulang undangan
                      </DropdownMenuItem>
                    </ShowForPermission>
                  )}
                  <ShowForPermission permission={PERMISSIONS.IAM_ROLE_READ}>
                    <DropdownMenuItem onClick={() => setAccessFor(user)}>
                      <KeyRound className="mr-2 h-4 w-4" /> Lihat akses
                    </DropdownMenuItem>
                  </ShowForPermission>
                  {/* Can't manage your own roles / status (self-lockout guard, mirrors the API). */}
                  {!isSelf && (
                    <ShowForPermission permission={PERMISSIONS.IAM_ROLE_ASSIGN}>
                      <DropdownMenuItem onClick={() => setRolesFor(user)}>
                        <UserCog className="mr-2 h-4 w-4" /> Kelola peran
                      </DropdownMenuItem>
                    </ShowForPermission>
                  )}
                  {!isSelf && (
                    <ShowForPermission permission={PERMISSIONS.IAM_USER_IMPERSONATE}>
                      <DropdownMenuItem onClick={() => void handleImpersonate(user.id)}>
                        <LogIn className="mr-2 h-4 w-4" /> Masuk sebagai
                      </DropdownMenuItem>
                    </ShowForPermission>
                  )}
                  {!isSelf && (
                    <ShowForPermission permission={PERMISSIONS.IAM_USER_UPDATE}>
                      <DropdownMenuItem onClick={() => setResetFor(user)}>
                        <KeyRound className="mr-2 h-4 w-4" /> Reset kata sandi
                      </DropdownMenuItem>
                    </ShowForPermission>
                  )}
                  {!isSelf && (
                    <ShowForPermission permission={PERMISSIONS.IAM_USER_UPDATE}>
                      {user.isActive ? (
                        <DropdownMenuItem onClick={() => setConfirm({ user, action: "deactivate" })}>Nonaktifkan</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onClick={() => setConfirm({ user, action: "activate" })}>
                          <ShieldCheck className="mr-2 h-4 w-4" /> Aktifkan
                        </DropdownMenuItem>
                      )}
                    </ShowForPermission>
                  )}
                  </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </ShowForPermission>
          );
        },
      },
    ],
    [currentUser?.id],
  );

  const roleOptions = useMemo(
    () => (rolesList.data ?? []).map((r) => ({ label: r.name, value: r.id })),
    [rolesList.data],
  );

  return (
    <PageContainer
      pageTitle="Pengguna"
      pageDescription="Kelola akun, status, dan peran pengguna."
      pageHeaderAction={
        <ShowForPermission permission={PERMISSIONS.IAM_USER_CREATE}>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Tambah pengguna
          </Button>
        </ShowForPermission>
      }
    >
      <ServerDataTable
        columns={columns}
        data={users}
        total={total}
        page={page}
        limit={limit}
        isLoading={list.isLoading || list.isFetching}
        onRefresh={() => void list.refetch()}
        isRefreshing={list.isFetching}
        onPageChange={setPage}
        getRowId={(u) => u.id}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
      >
        {(table) => (
          <>
            <StatFilterCards
              cards={cards}
              active={stat}
              onSelect={(key) => {
                setStat(key);
                table.getColumn("status")?.setFilterValue(key === "all" ? undefined : [key]);
              }}
            />
            <DataTableToolbar
              table={table}
              searchKey="pengguna"
              searchPlaceholder="Cari nama atau email…"
              facets={[
                { columnId: "status", title: "Status", options: [{ label: "Aktif", value: "Aktif" }, { label: "Nonaktif", value: "Nonaktif" }, { label: "Diarsipkan", value: "Diarsipkan" }] },
                ...(roleOptions.length > 0 ? [{ columnId: "role", title: "Peran", options: roleOptions }] : []),
              ]}
              rightActions={
                <RefreshButton
                  onRefresh={() => void list.refetch()}
                  isRefreshing={list.isFetching}
                />
              }
              bulkActions={[
                ...(canUpdate
                  ? [
                      { label: "Aktifkan", icon: <ShieldCheck className="size-4" />, onClick: (rows: User[]) => setBulk({ action: "activate", users: rows, reset: () => table.resetRowSelection() }) },
                      { label: "Nonaktifkan", onClick: (rows: User[]) => setBulk({ action: "deactivate", users: rows, reset: () => table.resetRowSelection() }) },
                    ]
                  : []),
                ...(canDelete
                  ? [{ label: "Arsipkan", variant: "destructive" as const, icon: <Archive className="size-4" />, onClick: (rows: User[]) => setBulk({ action: "delete", users: rows, reset: () => table.resetRowSelection() }) }]
                  : []),
              ]}
            />
          </>
        )}
      </ServerDataTable>

      <UserCreateDialog open={createOpen} onOpenChange={setCreateOpen} />

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm ? CONFIRM[confirm.action].title : ""}
        description={confirm ? CONFIRM[confirm.action].description(confirm.user.email) : ""}
        variant={confirm && CONFIRM[confirm.action].destructive ? "destructive" : "default"}
        confirmText={confirm ? CONFIRM[confirm.action].button : ""}
        isLoading={busy}
        onConfirm={onConfirm}
      />

      <ConfirmDialog
        open={bulk !== null}
        onOpenChange={(open) => !open && setBulk(null)}
        title={
          bulk?.action === "activate"
            ? `Aktifkan ${bulk.users.length} pengguna?`
            : bulk?.action === "deactivate"
              ? `Nonaktifkan ${bulk.users.length} pengguna?`
              : `Arsipkan ${bulk?.users.length ?? 0} pengguna?`
        }
        description={
          bulk?.action === "activate"
            ? "Pengguna terpilih akan dapat masuk kembali."
            : bulk?.action === "deactivate"
              ? "Pengguna terpilih kehilangan akses dan sesinya dicabut."
              : "Pengguna terpilih diarsipkan dan sesinya dicabut. Bisa dipulihkan dari filter Diarsipkan."
        }
        variant={bulk?.action === "activate" ? "default" : "destructive"}
        confirmText={bulk?.action === "activate" ? "Aktifkan" : bulk?.action === "deactivate" ? "Nonaktifkan" : "Arsipkan"}
        isLoading={bulkBusy}
        onConfirm={() => void runBulk()}
      />

      {resetFor && <UserPasswordDialog user={resetFor} open onOpenChange={(open) => !open && setResetFor(null)} />}
      {rolesFor && <UserRolesDialog user={rolesFor} open onOpenChange={(open) => !open && setRolesFor(null)} />}
      {accessFor && (
        <UserAccessDialog
          user={accessFor}
          open
          onOpenChange={(open) => !open && setAccessFor(null)}
          onManageRoles={() => setRolesFor(accessFor)}
        />
      )}
    </PageContainer>
  );
}
