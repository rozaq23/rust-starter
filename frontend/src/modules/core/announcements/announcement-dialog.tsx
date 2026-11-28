import { useRouterState } from "@tanstack/react-router";
import { ArrowRight, Megaphone } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/clock";
import { cn } from "@/lib/utils";

import { levelStyle, useActiveAnnouncements } from "./use-announcements";

const HOME = "/dashboard";

/**
 * Unread announcements, one at a time, in a dialog on Beranda (also right after signing in,
 * which lands there). "Nanti" hides it until the next visit to Beranda; "Sudah dibaca" marks
 * the one shown read and moves on. Read ones stay in the header's megaphone list.
 */
export function AnnouncementDialog() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { items, markRead } = useActiveAnnouncements();
  const [later, setLater] = useState(false);
  const onHome = pathname === HOME;

  // Leaving Beranda re-arms the dialog for the next visit.
  useEffect(() => {
    if (!onHome) setLater(false);
  }, [onHome]);

  const queue = items.filter((a) => a.display === "dialog" && !a.isRead);
  const current = queue[0];
  if (!current) return null;

  const style = levelStyle(current.level);
  const Icon = style.icon;
  const tone =
    style.variant === "destructive"
      ? "bg-destructive/10 text-destructive"
      : style.variant === "warning"
        ? "bg-warning/15 text-warning"
        : "bg-primary/10 text-primary";
  const last = queue.length === 1;

  return (
    <Dialog open={onHome && !later} onOpenChange={(open) => !open && setLater(true)}>
      <DialogContent className="max-w-lg gap-0 p-0">
        <DialogHeader className="flex-row items-center gap-2 space-y-0 border-b px-5 py-3 text-left">
          <Megaphone className="size-4 text-muted-foreground" />
          <DialogTitle className="flex-1 text-sm font-semibold">Pengumuman</DialogTitle>
          {queue.length > 1 && (
            <span className="mr-6 text-xs text-muted-foreground tabular-nums">1 dari {queue.length}</span>
          )}
        </DialogHeader>

        <div className="flex gap-4 px-5 py-5">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", tone)}>
            <Icon className="size-5" />
          </span>
          <div className="grid min-w-0 gap-2">
            <h3 className="text-lg leading-snug font-semibold">{current.title}</h3>
            {current.body && <p className="text-sm whitespace-pre-line text-muted-foreground">{current.body}</p>}
            <DialogDescription className="text-xs">
              {[style.label, current.endsAt ? `Sampai ${formatDateTime(current.endsAt)}` : null]
                .filter(Boolean)
                .join(" · ")}
            </DialogDescription>
          </div>
        </div>

        <DialogFooter className="border-t px-5 py-3">
          <Button type="button" variant="outline" onClick={() => setLater(true)}>
            Nanti
          </Button>
          <Button type="button" onClick={() => markRead([current.id])}>
            Sudah dibaca
            {!last && <ArrowRight className="ml-1 size-4" />}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
