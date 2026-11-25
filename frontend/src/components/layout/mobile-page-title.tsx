import { useLocation, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useMenu } from "@/hooks/use-menu";
import { bestMenuMatch } from "@/hooks/use-active-panel-section";

/** Rail destinations that are not part of the server-driven menu, so the lookup below cannot name them. */
const SHELL_TITLES: Record<string, string> = {
  "/dashboard": "Beranda",
  "/account": "Saya",
  "/me/struktur": "Struktur Organisasi",
  "/panduan": "Petunjuk Penggunaan",
  "/feedback": "Kirim Kritik & Saran",
};

/** Mobile-only header title + back button. */
export function MobilePageTitle() {
  const location = useLocation();
  const router = useRouter();
  const { sections } = useMenu();

  const label = (() => {
    if (location.pathname === "/dashboard") return SHELL_TITLES["/dashboard"];
    if (location.pathname.startsWith("/account")) return SHELL_TITLES["/account"];
    if (SHELL_TITLES[location.pathname]) return SHELL_TITLES[location.pathname];
    return bestMenuMatch(sections, location.pathname)?.item ?? "";
  })();

  const isTopLevel = location.pathname === "/dashboard" || location.pathname === "/account";

  const goBack = () => {
// `canGoBack()` is absent in some router versions; the history-length check is the fallback.
    const canGoBack = router.history.canGoBack?.() ?? window.history.length > 1;
    if (canGoBack) {
      router.history.back();
      return;
    }
    void router.navigate({ to: "/dashboard" });
  };

  return (
    <div className="flex min-w-0 items-center gap-1 md:hidden">
      {!isTopLevel && (
        <Button
          variant="ghost"
          size="icon"
          className="-ml-2 size-8 shrink-0"
          aria-label="Kembali"
          onClick={goBack}
        >
          <ChevronLeft className="size-5" />
        </Button>
      )}
      <span className="min-w-0 truncate text-sm font-semibold">{label}</span>
    </div>
  );
}
