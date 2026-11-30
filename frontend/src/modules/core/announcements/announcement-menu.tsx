import { CheckCheck, Megaphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDateTime } from "@/lib/clock";
import { cn } from "@/lib/utils";

import { levelStyle, showAnnouncement, useActiveAnnouncements } from "./use-announcements";

import type { ActiveAnnouncement } from "@/bindings/ActiveAnnouncement";

/** "s.d. 30/11/2026 17:00" for one that ends, nothing for one that runs on. */
const until = (a: ActiveAnnouncement) => (a.endsAt ? `Sampai ${formatDateTime(a.endsAt)}` : null);

/**
 * Header megaphone: every live announcement for this user, whatever its display, so a closed
 * banner or a postponed popup can be read again. Hidden when there is none.
 */
export function AnnouncementMenu() {
  const { items, markRead } = useActiveAnnouncements();
  if (items.length === 0) return null;
  const unread = items.filter((a) => !a.isRead);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative size-8" aria-label={`Pengumuman, ${unread.length} belum dibaca`}>
          <Megaphone className="size-4" />
          {unread.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-(--radius-pill) bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Pengumuman</span>
          {unread.length > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => markRead(unread.map((a) => a.id))}>
              <CheckCheck className="mr-1 size-3.5" /> Tandai semua dibaca
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-[28rem]">
          {items.map((a) => {
            const style = levelStyle(a.level);
            const Icon = style.icon;
            return (
              <Button
                key={a.id}
                type="button"
                variant="ghost"
                onClick={() => {
                  if (!a.isRead) markRead([a.id]);
                  showAnnouncement(a.id);
                }}
                className={cn(
                  "flex h-auto w-full items-start justify-start gap-3 rounded-none border-b px-3 py-3 text-left font-normal whitespace-normal last:border-0 motion-safe:hover:scale-100 motion-safe:active:scale-100",
                  !a.isRead && "bg-primary/5",
                )}
              >
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    style.variant === "destructive" ? "text-destructive" : style.variant === "warning" ? "text-warning" : "text-primary",
                  )}
                />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {!a.isRead && <span className="size-2 shrink-0 rounded-(--radius-pill) bg-primary" />}
                    {a.title}
                  </span>
                  {a.body && <span className="text-xs whitespace-pre-line text-muted-foreground">{a.body}</span>}
                  <span className="text-[11px] text-muted-foreground">
                    {[style.label, until(a)].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </Button>
            );
          })}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
