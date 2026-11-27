import { useMemo } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { House, Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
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
        <Button
          type="button"
          variant="ghost"
          onClick={() => setOpenMobile(true)}
          className={cn(TAB, "w-[4.5rem] shrink-0 text-muted-foreground")}
        >
          <Menu className="size-5" />
          <span className="max-w-full truncate px-0.5 text-[10px] leading-none">Menu</span>
        </Button>
      </div>
    </nav>
  );
}

/** One bottom-bar tab: icon over a short label, full bar height. */
const TAB = "h-full min-w-0 flex-col gap-1 rounded-none px-0 motion-safe:hover:scale-100 motion-safe:active:scale-100";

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
    <Button asChild variant="ghost" className={cn(TAB, active ? "text-primary hover:text-primary" : "text-muted-foreground", className)}>
      <Link to={to} aria-current={active ? "page" : undefined}>
        <Icon className="size-5" />
        <span className="max-w-full truncate px-0.5 text-[10px] leading-none">{label}</span>
      </Link>
    </Button>
  );
}
