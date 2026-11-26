import { useState } from "react";
import { AlertTriangle, Info, Megaphone, X } from "lucide-react";

import { $api } from "@/lib/api";
import { cn } from "@/lib/utils";

import type { AnnouncementResponse } from "@/bindings/AnnouncementResponse";

const DISMISSED_KEY = "dismissed-announcements";

/** `id:updatedAt`, so an edited announcement shows again. */
const dismissKey = (a: AnnouncementResponse) => `${a.id}:${a.updatedAt}`;

const STYLE: Record<string, { box: string; icon: typeof Info }> = {
  info: { box: "border-sky-500/30 bg-sky-500/10 text-sky-900 dark:text-sky-100", icon: Info },
  warning: { box: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-100", icon: Megaphone },
  danger: { box: "border-destructive/30 bg-destructive/10 text-destructive", icon: AlertTriangle },
};

function readDismissed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/** Live announcements for the signed-in user, under the header. */
export function AnnouncementBanner() {
  const active = $api.useQuery("get", "/api/announcements/active", {}, { staleTime: 5 * 60_000 });
  const [dismissed, setDismissed] = useState(readDismissed);
  const visible = (active.data ?? []).filter((a) => !dismissed.includes(dismissKey(a)));
  if (visible.length === 0) return null;

  const dismiss = (a: AnnouncementResponse) => {
    // Keep only keys of announcements still live, so the list never grows forever.
    const live = new Set((active.data ?? []).map(dismissKey));
    const next = [...dismissed.filter((k) => live.has(k)), dismissKey(a)];
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    setDismissed(next);
  };

  return (
    <div className="flex flex-col">
      {visible.map((a) => {
        const style = STYLE[a.level] ?? STYLE.info;
        const Icon = style.icon;
        return (
          <div key={a.id} role="status" className={cn("flex items-start gap-3 border-b px-4 py-2.5 lg:px-6", style.box)}>
            <Icon className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">{a.title}</span>
              {a.body && <p className="whitespace-pre-line opacity-90">{a.body}</p>}
            </div>
            <button
              type="button"
              aria-label="Tutup pengumuman"
              onClick={() => dismiss(a)}
              className="rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
