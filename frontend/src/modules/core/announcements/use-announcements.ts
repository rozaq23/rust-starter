import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Info, Megaphone } from "lucide-react";
import { useSyncExternalStore } from "react";

import { $api } from "@/lib/api";

import type { ActiveAnnouncement } from "@/bindings/ActiveAnnouncement";

const ACTIVE = ["get", "/api/internal/announcements/active"] as const;

/** How each level looks: the `Alert` variant, its icon, and the icon's tinted tile. */
export const LEVEL_STYLE: Record<
  string,
  { variant: "info" | "warning" | "destructive"; icon: typeof Info; label: string; tile: string }
> = {
  info: { variant: "info", icon: Info, label: "Info", tile: "bg-primary/10 text-primary" },
  warning: { variant: "warning", icon: Megaphone, label: "Peringatan", tile: "bg-warning/15 text-warning" },
  danger: { variant: "destructive", icon: AlertTriangle, label: "Penting", tile: "bg-destructive/10 text-destructive" },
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

// The announcement opened from the header's list, shown in the dialog on any page.
let shownId: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Open one announcement in the dialog (`null` closes it). */
export function showAnnouncement(id: string | null) {
  shownId = id;
  for (const listener of listeners) listener();
}

export const useShownAnnouncement = () => useSyncExternalStore(subscribe, () => shownId);
