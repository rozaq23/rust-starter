import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { $api } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { cn } from "@/lib/utils";

import type { NotificationItem } from "@/bindings/NotificationItem";

/** Header bell: the signed-in user's newest notifications. */
export function NotificationBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // ponytail: polls every minute; push over SSE/WebSocket if notifications must be instant.
  const feed = $api.useQuery("get", "/api/internal/notifications", {}, { refetchInterval: 60_000 });
  const readOne = $api.useMutation("post", "/api/internal/notifications/{id}/read");
  const readAll = $api.useMutation("post", "/api/internal/notifications/read-all");
  const unread = feed.data?.unread ?? 0;
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/notifications"] });

  const open = (n: NotificationItem) => {
    if (!n.read) readOne.mutate({ params: { path: { id: n.id } } }, { onSuccess: refresh });
    if (n.url) void navigate({ to: n.url });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative size-8" aria-label={`Notifikasi, ${unread} belum dibaca`}>
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">Notifikasi</span>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => readAll.mutate({}, { onSuccess: refresh })}>
              <CheckCheck className="mr-1 size-3.5" /> Tandai semua dibaca
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-96">
          {(feed.data?.items ?? []).length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Belum ada notifikasi.</p>
          )}
          {(feed.data?.items ?? []).map((n) => (
            <Button
              key={n.id}
              type="button"
              variant="ghost"
              onClick={() => open(n)}
              className={cn(
                "grid h-auto w-full justify-items-start gap-0.5 rounded-none border-b px-3 py-2.5 text-left font-normal whitespace-normal last:border-0 motion-safe:hover:scale-100 motion-safe:active:scale-100",
                !n.read && "bg-primary/5",
              )}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                {!n.read && <span className="size-2 shrink-0 rounded-full bg-primary" />}
                {n.title}
              </span>
              {n.body && <span className="line-clamp-2 text-xs text-muted-foreground">{n.body}</span>}
              <span className="text-[11px] text-muted-foreground">{formatDateTime(n.createdAt)}</span>
            </Button>
          ))}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
