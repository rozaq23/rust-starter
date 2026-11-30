import { useRouterState } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight, Megaphone } from "lucide-react";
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

import { levelStyle, showAnnouncement, useActiveAnnouncements, useShownAnnouncement } from "./use-announcements";

import type { ActiveAnnouncement } from "@/bindings/ActiveAnnouncement";

const HOME = "/dashboard";

/** The image, video file or YouTube video an announcement carries, full width. */
function AnnouncementMedia({ a }: { a: ActiveAnnouncement }) {
  if (a.youtubeId) {
    return (
      <div className="aspect-video overflow-hidden rounded-md bg-muted">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${a.youtubeId}`}
          title={a.title}
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="size-full"
        />
      </div>
    );
  }
  if (!a.mediaUrl) return null;
  if (a.mediaKind === "video") {
    return <video src={a.mediaUrl} controls preload="metadata" className="max-h-80 w-full rounded-md bg-black" />;
  }
  // Media sends the smallest WebP version at least `w` wide; the browser picks by screen.
  return (
    <img
      src={`${a.mediaUrl}?w=800`}
      srcSet={`${a.mediaUrl}?w=800 800w, ${a.mediaUrl}?w=1600 1600w`}
      sizes="(max-width: 672px) 100vw, 672px"
      alt=""
      className="max-h-80 w-full rounded-md bg-muted/40 object-contain"
    />
  );
}

/**
 * The announcement dialog, in two modes:
 * - on Beranda (also right after signing in, which lands there): unread dialog announcements,
 *   browsable with ‹ ›; "Nanti" hides it until the next visit, "Sudah dibaca" marks the one
 *   shown read and moves on;
 * - anywhere: one announcement opened from the header's megaphone list.
 */
export function AnnouncementDialog() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const shownId = useShownAnnouncement();
  const { items, markRead } = useActiveAnnouncements();
  const [later, setLater] = useState(false);
  const [index, setIndex] = useState(0);
  const onHome = pathname === HOME;

  // Leaving Beranda re-arms the dialog for the next visit.
  useEffect(() => {
    if (!onHome) setLater(false);
  }, [onHome]);

  const shown = shownId ? items.find((a) => a.id === shownId) : undefined;
  const queue = shown ? [shown] : items.filter((a) => a.display === "dialog" && !a.isRead);
  const at = Math.min(index, queue.length - 1);
  const current = queue[at];
  if (!current) return null;

  const open = shown !== undefined || (onHome && !later);
  const close = () => (shown ? showAnnouncement(null) : setLater(true));
  const style = levelStyle(current.level);
  const Icon = style.icon;
  const hasMedia = Boolean(current.youtubeId || current.mediaUrl);
  const hasNext = at < queue.length - 1;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className={cn("gap-0 p-0", hasMedia ? "sm:max-w-2xl" : "sm:max-w-lg")}>
        <DialogHeader className="flex-row items-center gap-2 space-y-0 border-b px-5 py-2.5 text-left">
          <Megaphone className="size-4 text-muted-foreground" />
          <DialogTitle className="flex-1 text-sm font-semibold">Pengumuman</DialogTitle>
          {queue.length > 1 && (
            <div className="mr-7 flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="Pengumuman sebelumnya"
                disabled={at === 0}
                onClick={() => setIndex(at - 1)}
              >
                <ChevronLeft />
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums">
                {at + 1} dari {queue.length}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="Pengumuman berikutnya"
                disabled={!hasNext}
                onClick={() => setIndex(at + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </DialogHeader>

        <div className="grid max-h-[70svh] gap-4 overflow-y-auto px-5 py-5">
          <AnnouncementMedia a={current} />
          <div className="flex gap-4">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", style.tile)}>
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
        </div>

        <DialogFooter className="border-t px-5 py-3">
          {shown ? (
            <Button type="button" onClick={close}>
              Tutup
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={close}>
                Nanti
              </Button>
              <Button type="button" onClick={() => markRead([current.id])}>
                Sudah dibaca
                {queue.length > 1 && <ArrowRight className="ml-1 size-4" />}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
