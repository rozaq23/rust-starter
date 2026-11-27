import { ArrowLeftRight, UserCog } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { stopImpersonation } from "@/lib/auth";
import { getImpersonation } from "@/lib/token";

/** Persistent impersonation banner (T9.34). */
export function ImpersonationBanner() {
  const imp = getImpersonation();
  if (!imp) return null;

  return (
    <Alert variant="warning" className="rounded-none border-x-0 border-t-0 lg:px-6">
      <UserCog />
      <AlertTitle className="truncate">Masuk sebagai {imp.target.email}</AlertTitle>
      <AlertDescription className="flex w-full flex-wrap items-center justify-between gap-2 text-current/80">
        <span className="min-w-0">
          Tindakan dicatat atas nama <span className="font-medium text-current">{imp.original.email}</span>.
        </span>
        <Button size="sm" variant="outline" className="bg-background/60" onClick={() => void stopImpersonation()}>
          <ArrowLeftRight /> Kembali ke akun asli
        </Button>
      </AlertDescription>
    </Alert>
  );
}
