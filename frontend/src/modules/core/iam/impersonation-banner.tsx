import { ArrowLeftRight, UserCog } from "lucide-react";

import { Button } from "@/components/ui/button";
import { stopImpersonation } from "@/lib/auth";
import { getImpersonation } from "@/lib/token";

/** Persistent impersonation banner (T9.34). */
export function ImpersonationBanner() {
  const imp = getImpersonation();
  if (!imp) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 lg:px-6"
    >
      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <UserCog className="size-4" />
        <span className="absolute top-0 right-0 size-2 animate-pulse rounded-full bg-amber-500 ring-2 ring-background" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="text-[11px] font-medium tracking-wide text-amber-700 uppercase dark:text-amber-300">
          Mode masuk sebagai
        </span>
        <span className="truncate text-sm font-semibold">{imp.target.email}</span>
      </div>
      <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">
        Tindakan dicatat atas nama{" "}
        <span className="font-medium text-foreground">{imp.original.email}</span>
      </span>
      <Button
        size="sm"
        variant="outline"
        className="h-8 shrink-0 border-amber-500/40 bg-background/60 hover:bg-amber-500/10"
        onClick={() => void stopImpersonation()}
      >
        <ArrowLeftRight className="size-3.5" /> Kembali ke akun asli
      </Button>
    </div>
  );
}
