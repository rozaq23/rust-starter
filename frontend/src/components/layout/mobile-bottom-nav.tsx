import { useMemo } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { House, Menu } from "lucide-react";

import { useSidebar } from "@/components/ui/sidebar";
import { useMenu } from "@/hooks/use-menu";
import { matchRoute } from "@/hooks/use-active-panel-section";
import { menuIcon } from "@/lib/menu-icons";
import { cn } from "@/lib/utils";

/** Menu items shown between the two anchors. */
const TAB_SLOTS = 3;

import type { LucideIcon } from "lucide-react";

/** Mobile-only bottom navigation (< md). */
export function MobileBottomNav() {
  const location = useLocation();
  const { sections } = useMenu();
  const { setOpenMobile } = useSidebar();

  // The first menu items the user may open; the menu sheet holds the rest.
  const slots = useMemo(() => sections.flatMap((s) => s.items).slice(0, TAB_SLOTS), [sections]);

  return (
    <nav
      data-tour="app-sidebar"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Navigasi utama"
    >
      {/* The anchors get a fixed width and stop sharing space with the slots. */}
      <div className="mx-auto flex h-16 max-w-lg items-stretch px-1">
        <NavTab
          to="/dashboard"
          icon={House}
          label="Beranda"
          active={matchRoute(location.pathname, "/dashboard")}
          className="w-[4.5rem] shrink-0"
        />

        <div className="flex min-w-0 flex-1">
          {slots.map((slot) => (
            <NavTab
              key={slot.route}
              to={slot.route}
              icon={menuIcon(slot.icon)}
              label={slot.label}
              active={matchRoute(location.pathname, slot.route)}
              className="min-w-0 flex-1"
            />
          ))}
        </div>

        {/* The right anchor opens the menu sheet rather than navigating. */}
        <button
          type="button"
          onClick={() => setOpenMobile(true)}
          className="flex w-[4.5rem] min-w-0 shrink-0 flex-col items-center justify-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
        >
          <Menu className="size-5 shrink-0" />
          <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-none">Menu</span>
        </button>
      </div>
    </nav>
  );
}

function NavTab({
  to,
  icon: Icon,
  label,
  active,
  className,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
  className?: string;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-w-0 flex-col items-center justify-center gap-1 transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Icon className="size-5 shrink-0" />
      <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-none">{label}</span>
    </Link>
  );
}
