import { Leaf, Lock, X } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { themedFavicon } from "@/lib/favicon";
import { LoginBrandMark } from "@/modules/core/login/login-parts";

const mediaUrl = (id: string) => (id ? `/api/media/${id}/file?w=320` : null);

/**
 * Pengaturan › Umum's drafts as people will meet them: the browser tab, the sidebar rail and
 * the login page, redrawn as the admin types or picks, before anything is saved.
 */
export function BrandPreview({ name, logoId, faviconId }: { name: string; logoId: string; faviconId: string }) {
  const logo = mediaUrl(logoId);
  // Same fallbacks as the app: the favicon, else the logo, else the Leaf in the theme colour.
  const favicon = mediaUrl(faviconId) ?? logo ?? themedFavicon();
  const appName = name.trim() || "Nama aplikasi";

  return (
    <Card className="gap-0 py-0 shadow-(--shadow-card) xl:sticky xl:top-20">
      <CardHeader className="border-b py-4 [.border-b]:pb-4">
        <CardTitle className="text-sm">Pratinjau</CardTitle>
        <CardDescription className="text-xs">Berubah saat Anda mengetik, sebelum disimpan.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 py-4">
        <Scene caption="Tab browser">
          <div className="rounded-md border bg-muted/60 pt-2">
            <div className="ml-2 flex w-56 max-w-[85%] items-center gap-2 rounded-t-md border border-b-0 bg-card px-2.5 py-1.5">
              <img src={favicon} alt="" className="size-4 shrink-0 rounded-sm object-contain" />
              <span className="min-w-0 flex-1 truncate text-xs">{appName}</span>
              <X className="size-3 shrink-0 text-muted-foreground" />
            </div>
            <div className="flex items-center gap-2 border-t bg-card px-2.5 py-2">
              <Lock className="size-3 text-muted-foreground" />
              <span className="truncate rounded-(--radius-pill) bg-muted px-2.5 py-0.5 text-[11px] text-muted-foreground">
                {window.location.host}/dashboard
              </span>
            </div>
          </div>
        </Scene>

        <Scene caption="Sidebar">
          <div className="flex h-24 overflow-hidden rounded-md border">
            <div className="flex w-12 flex-col items-center gap-2.5 bg-rail py-2.5">
              <span className="flex size-8 items-center justify-center overflow-hidden rounded-md bg-rail-active text-rail-active-foreground">
                {logo ? <img src={logo} alt="" className="size-full object-cover" /> : <Leaf className="size-4" />}
              </span>
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-5 rounded-sm bg-rail-foreground/20" />
              ))}
            </div>
            <div className="grid flex-1 content-start gap-2 bg-sidebar p-3">
              <Skeleton className="h-2.5 w-20 animate-none" />
              <Skeleton className="h-2 w-28 animate-none" />
              <Skeleton className="h-2 w-24 animate-none" />
              <Skeleton className="h-2 w-16 animate-none" />
            </div>
          </div>
        </Scene>

        <Scene caption="Halaman login">
          <div className="grid gap-2 rounded-md border bg-background p-3">
            <LoginBrandMark brand={{ name: appName, logoUrl: logo ?? "/logo.svg" }} className="min-w-0" />
            <Skeleton className="h-5 w-full animate-none" />
            <Skeleton className="h-5 w-full animate-none" />
            <Skeleton className="h-5 w-full animate-none bg-primary/70" />
          </div>
        </Scene>
      </CardContent>
    </Card>
  );
}

function Scene({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <figure className="grid gap-1.5">
      {children}
      <figcaption className="text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}
