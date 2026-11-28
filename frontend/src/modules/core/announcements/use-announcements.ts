import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Info, Megaphone } from "lucide-react";

import { $api } from "@/lib/api";

import type { ActiveAnnouncement } from "@/bindings/ActiveAnnouncement";

const ACTIVE = ["get", "/api/internal/announcements/active"] as const;

/** How each level looks: the `Alert` variant and its icon. */
export const LEVEL_STYLE: Record<string, { variant: "info" | "warning" | "destructive"; icon: typeof Info; label: string }> = {
  info: { variant: "info", icon: Info, label: "Info" },
  warning: { variant: "warning", icon: Megaphone, label: "Peringatan" },
  danger: { variant: "destructive", icon: AlertTriangle, label: "Penting" },
};

export const levelStyle = (level: string) => LEVEL_STYLE[level] ?? LEVEL_STYLE.info!;

/** The live announcements for the signed-in user, and marking them read (shown read at once). */
export function useActiveAnnouncements() {
  const queryClient = useQueryClient();
  const active = $api.useQuery("get", "/api/internal/announcements/active", {}, { staleTime: 60_000, refetchInterval: 5 * 60_000 });
  const read = $api.useMutation("post", "/api/internal/announcements/read");

  const markRead = (ids: string[]) => {
    if (ids.length === 0) return;
    queryClient.setQueriesData<ActiveAnnouncement[]>({ queryKey: ACTIVE }, (list) =>
      list?.map((a) => (ids.includes(a.id) ? { ...a, isRead: true } : a)),
    );
    read.mutate(
      { body: { ids } },
      { onSettled: () => void queryClient.invalidateQueries({ queryKey: ACTIVE }) },
    );
  };

  return { items: active.data ?? [], markRead };
}
