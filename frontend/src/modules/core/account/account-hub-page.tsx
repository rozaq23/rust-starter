import { Link } from "@tanstack/react-router";
import { ChevronRight, LayoutGrid, LogOut, Search, ShieldCheck, UserCog } from "lucide-react";

import { MobileMenu } from "@/components/layout/mobile-menu";
import { PageContainer } from "@/components/layout/page-container";
import { ThemeModeToggle } from "@/components/themes/theme-mode-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { openCommandPalette } from "@/modules/core/search/command-palette";
import { APP_PATHS } from "@/config/app-paths";
import { useAuth } from "@/hooks/use-auth";
import { useLogout } from "@/hooks/use-logout";

/** "Saya" — the mobile bar's right anchor, and the home of everything personal. */
export function AccountHubPage() {
  const { user } = useAuth();
  const handleLogout = useLogout();

  return (
    <PageContainer pageTitle="Saya" pageDescription={user?.email ?? ""}>
      <div className="flex flex-col gap-4">
        <Card className="flex flex-row items-center gap-3 p-3">
          <Avatar className="size-10">
            <AvatarFallback className="bg-primary/10 text-sm font-bold text-primary">
              {user?.email?.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate text-sm font-semibold">{user?.email}</span>
            <span className="truncate text-xs capitalize text-muted-foreground">
              {user?.role?.toLowerCase() ?? "user"}
            </span>
          </div>
          <ThemeModeToggle />
        </Card>

        <Card className="divide-y p-0">
          <button
            type="button"
            onClick={openCommandPalette}
            className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-accent"
          >
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-sm">Cari</span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </button>
          <HubLink to={APP_PATHS.SETTINGS_PROFILE} icon={UserCog} label="Profil" />
          <HubLink to={APP_PATHS.SETTINGS_SECURITY} icon={ShieldCheck} label="Keamanan" />
        </Card>

        <section className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 px-1 text-sm font-semibold">
            <LayoutGrid className="size-4 text-muted-foreground" />
            Semua Menu
          </h3>
          {/* A fixed height so the embedded menu scrolls inside its own card. */}
          <Card className="h-[26rem] overflow-hidden p-0">
            <MobileMenu />
          </Card>
        </section>

        <Button variant="outline" onClick={handleLogout} className="w-full">
          <LogOut className="size-4" />
          Keluar
        </Button>
      </div>
    </PageContainer>
  );
}

function HubLink({
  to,
  icon: Icon,
  label,
}: {
  to: string;
  icon: typeof UserCog;
  label: string;
}) {
  return (
    <Link to={to} className="flex items-center gap-3 px-3 py-3 hover:bg-accent">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
