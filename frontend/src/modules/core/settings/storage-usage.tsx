import { useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";

import type { StorageUsage as Usage } from "@/bindings/StorageUsage";

const place = (driver: string) => (driver === "s3" ? "S3" : "server");
const elsewhere = (u?: Usage) => (!u ? 0 : u.active === "s3" ? u.local : u.s3);

/** Where Media files live, and a button that moves the rest to the active storage (Storage page aside). */
export function StorageUsage({ canMove }: { canMove: boolean }) {
  const [moving, setMoving] = useState(false);
  const usage = $api.useQuery("get", "/api/internal/settings/storage/usage", {}, {
    // Follow a running move until nothing is left behind.
    refetchInterval: (q) => (moving && elsewhere(q.state.data) > 0 ? 2000 : false),
  });
  const migrate = $api.useMutation("post", "/api/internal/settings/storage/migrate");
  if (!usage.data) return null;
  const { local, s3, active } = usage.data;
  const left = elsewhere(usage.data);

  return (
    <div className="grid gap-2 border-t pt-4 text-xs text-muted-foreground">
        <span>
          File di Media: {local} di server, {s3} di S3. File baru disimpan di {place(active)}.
          {left > 0 && ` ${left} file lama tetap dibaca dari lokasi asalnya.`}
        </span>
        {left > 0 && canMove && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={migrate.isPending || moving}
            onClick={() =>
              migrate.mutate(
                {},
                {
                  onSuccess: () => {
                    setMoving(true);
                    toast.success(`Memindahkan ${left} file ke ${place(active)} di latar belakang. Tautan tidak berubah.`);
                  },
                  onError: (e: unknown) =>
                    toast.error(e instanceof ApiClientError ? e.userMessage : "Pemindahan gagal dimulai."),
                },
              )
            }
          >
            <ArrowRightLeft className="mr-2 size-4" />
            {moving ? "Memindahkan…" : `Pindahkan ${left} file ke ${place(active)}`}
          </Button>
        )}
    </div>
  );
}
