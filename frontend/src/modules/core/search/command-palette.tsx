import { useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  User,
  UserCog,
  Users,
} from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { APP_PATHS } from "@/config/app-paths";
import { useMenu } from "@/hooks/use-menu";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { menuIcon } from "@/lib/menu-icons";
import { PERMISSIONS } from "@/lib/rbac";

import type { Permission } from "@/lib/rbac";

/** Fired to open the palette from elsewhere (e.g. the header search button). */
export const COMMAND_PALETTE_OPEN_EVENT = "command-palette:open";

/** Dispatch from any component to open the global command palette. */
export function openCommandPalette(): void {
  document.dispatchEvent(new CustomEvent(COMMAND_PALETTE_OPEN_EVENT));
}

interface StaticAction {
  label: string;
  to: string;
  icon: LucideIcon;
  permission?: Permission;
}

/** Non-navigation "actions" (the 4th search facet): personal + system shortcuts. */
const ACTIONS: StaticAction[] = [
  { label: "Buka Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Profil Saya", to: APP_PATHS.SETTINGS_PROFILE, icon: User },
  { label: "Keamanan Akun", to: APP_PATHS.SETTINGS_SECURITY, icon: ShieldCheck },
];

/** Global search / command palette (T9.31). */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const navigate = useNavigate();
  const { can } = useMe();
  const { sections } = useMenu();

  const trimmed = deferredQuery.trim();
  const canReadUsers = can(PERMISSIONS.IAM_USER_READ);
  const canReadRoles = can(PERMISSIONS.IAM_ROLE_READ);

  // Global ⌘K / Ctrl+K toggle, plus a custom event so the header button can open it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpen);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpen);
    };
  }, []);

  const users = $api.useQuery(
    "get",
    "/api/internal/users",
    { params: { query: { search: trimmed, pageSize: 6 } } },
    { enabled: open && canReadUsers && trimmed.length > 0 },
  );
  const roles = $api.useQuery("get", "/api/internal/roles", {}, { enabled: open && canReadRoles });

  const go = (to: string) => {
    setOpen(false);
    setQuery("");
    void navigate({ to });
  };

  const menuItems = sections.flatMap((s) => s.items ?? []);
  const roleItems = trimmed.length > 0 ? (roles.data ?? []) : [];
  const userItems = trimmed.length > 0 ? (users.data?.data ?? []) : [];

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Pencarian global"
      description="Cari menu, pengguna, peran, dan aksi."
    >
      <CommandInput
        placeholder="Cari menu, pengguna, peran, aksi…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>Tidak ada hasil.</CommandEmpty>

        <CommandGroup heading="Navigasi">
          {menuItems.map((item) => {
            const Icon = menuIcon(item.icon);
            return (
              <CommandItem
                key={`menu-${item.route}`}
                value={`menu-${item.route}`}
                keywords={[item.label]}
                onSelect={() => go(item.route)}
              >
                <Icon />
                <span>{item.label}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandGroup heading="Aksi">
          {ACTIONS.filter((a) => !a.permission || can(a.permission)).map((a) => (
            <CommandItem
              key={`action-${a.to}-${a.label}`}
              value={`action-${a.to}-${a.label}`}
              keywords={[a.label]}
              onSelect={() => go(a.to)}
            >
              <a.icon />
              <span>{a.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        {userItems.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Pengguna">
              {userItems.map((u) => (
                <CommandItem
                  key={`user-${u.id}`}
                  value={`user-${u.id}`}
                  keywords={[u.name, u.email].filter(Boolean) as string[]}
                  onSelect={() => go("/core/users")}
                >
                  <Users />
                  <span className="truncate">
                    {u.name}
                    <span className="ml-2 text-xs text-muted-foreground">{u.email}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {roleItems.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Peran">
              {roleItems.map((r) => (
                <CommandItem
                  key={`role-${r.id}`}
                  value={`role-${r.id}`}
                  keywords={[r.name]}
                  onSelect={() => go("/core/roles")}
                >
                  {r.isSystem ? <Shield /> : <UserCog />}
                  <span>{r.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
