import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

import { levelStyle, useActiveAnnouncements } from "./use-announcements";

/**
 * Announcements the admin pinned: a strip under the header on every page, with no close
 * button. It goes when its schedule ends or the admin changes or deletes it.
 */
export function AnnouncementPinned() {
  const { items } = useActiveAnnouncements();
  const pinned = items.filter((a) => a.display === "pinned");
  if (pinned.length === 0) return null;

  return (
    <div className="flex flex-col">
      {pinned.map((a) => {
        const style = levelStyle(a.level);
        const Icon = style.icon;
        return (
          <Alert key={a.id} role="status" variant={style.variant} className="rounded-none border-x-0 border-t-0 lg:px-6">
            <Icon />
            <AlertTitle className="line-clamp-none">{a.title}</AlertTitle>
            {a.body && <AlertDescription className="whitespace-pre-line text-current/90">{a.body}</AlertDescription>}
          </Alert>
        );
      })}
    </div>
  );
}
