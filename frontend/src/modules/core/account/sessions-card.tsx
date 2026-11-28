import { toast } from "sonner";
import { Laptop, LogOut, MonitorSmartphone } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { formatDateTime } from "@/lib/clock";
import { rangeKeys } from "@/lib/utils";

/** Active sessions with per-session revoke + revoke-all (T1.9 / T2.20). */
export function SessionsCard() {
  const queryClient = useQueryClient();
  const list = $api.useQuery("get", "/api/internal/auth/sessions");
  const revoke = $api.useMutation("post", "/api/internal/auth/revoke-session");
  const revokeAll = $api.useMutation("post", "/api/internal/auth/revoke-sessions");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/auth/sessions"] });
  const onError = (e: unknown) =>
    toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal mencabut sesi.");

  const sessions = list.data?.sessions ?? [];

  return (
    <SectionCard
      icon={MonitorSmartphone}
      title="Sesi aktif"
      desc="Perangkat yang sedang masuk ke akun Anda."
      bodyClassName="divide-y p-0"
      action={
        sessions.length > 1 && (
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            disabled={revokeAll.isPending}
            onClick={() =>
              revokeAll.mutate(
                {},
                {
                  onSuccess: () => {
                    toast.success("Semua sesi lain dicabut.");
                    void invalidate();
                  },
                  onError,
                },
              )
            }
          >
            <LogOut className="size-3.5" /> Cabut semua
          </Button>
        )
      }
    >
        {list.isLoading &&
          rangeKeys(2, "sk").map((k) => <Skeleton key={k} className="m-4 h-10" />)}

        {!list.isLoading &&
          sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
              {/* `min-w-0`: a flex item defaults to `min-width:auto` and refuses to shrink. */}
              <div className="flex min-w-0 items-center gap-3">
                <Laptop className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {s.ipAddress ?? "IP tak diketahui"}
                    {s.isCurrent && (
                      <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Saat ini</Badge>
                    )}
                  </div>
                  <div className="truncate text-xs text-muted-foreground" title={s.userAgent ?? undefined}>
                    Terakhir aktif {formatDateTime(s.lastSeenAt)}{s.userAgent ? `, ${s.userAgent}` : ""}
                  </div>
                </div>
              </div>
              {!s.isCurrent && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={revoke.isPending}
                  onClick={() =>
                    revoke.mutate(
                      { body: { sessionId: s.id } },
                      {
                        onSuccess: () => {
                          toast.success("Sesi dicabut.");
                          void invalidate();
                        },
                        onError,
                      },
                    )
                  }
                >
                  Cabut
                </Button>
              )}
            </div>
          ))}
    </SectionCard>
  );
}
