import { useState } from "react";
import { AlertTriangle, Info, Megaphone, X } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { $api } from "@/lib/api";

import type { AnnouncementResponse } from "@/bindings/AnnouncementResponse";

const DISMISSED_KEY = "dismissed-announcements";

/** `id:updatedAt`, so an edited announcement shows again. */
const dismissKey = (a: AnnouncementResponse) => `${a.id}:${a.updatedAt}`;

const STYLE: Record<string, { variant: "info" | "warning" | "destructive"; icon: typeof Info }> = {
  info: { variant: "info", icon: Info },
  warning: { variant: "warning", icon: Megaphone },
  danger: { variant: "destructive", icon: AlertTriangle },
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
          <Alert key={a.id} role="status" variant={style.variant} className="rounded-none border-x-0 border-t-0 pr-12 lg:px-6 lg:pr-12">
            <Icon />
            <AlertTitle className="line-clamp-none">{a.title}</AlertTitle>
            {a.body && <AlertDescription className="whitespace-pre-line text-current/90">{a.body}</AlertDescription>}
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Tutup pengumuman"
              onClick={() => dismiss(a)}
              className="absolute top-2.5 right-3 lg:right-5"
            >
              <X />
            </Button>
          </Alert>
        );
      })}
    </div>
  );
}
