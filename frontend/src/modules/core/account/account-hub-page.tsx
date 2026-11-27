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
          <Button type="button" variant="ghost" onClick={openCommandPalette} className={HUB_ROW}>
            <Search className="text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-left">Cari</span>
            <ChevronRight className="text-muted-foreground" />
          </Button>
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

/** A full-width menu row inside a card. */
const HUB_ROW = "h-auto w-full justify-start gap-3 rounded-none px-3 py-3 font-normal motion-safe:hover:scale-100 motion-safe:active:scale-100";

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
    <Button asChild variant="ghost" className={HUB_ROW}>
      <Link to={to}>
        <Icon className="text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <ChevronRight className="text-muted-foreground" />
      </Link>
    </Button>
  );
}
