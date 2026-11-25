import { Loader2 } from "lucide-react";
import * as React from "react";

/** Fires `onReach` while it is on screen; re-arms every render, so a short page keeps loading. */
export function InfiniteScrollSentinel({
  onReach,
  disabled = false,
  loading = false,
}: {
  onReach: () => void;
  disabled?: boolean;
  /** The next page is on its way; shows a spinner where the rows will land. */
  loading?: boolean;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const element = ref.current;
    if (!element || disabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onReach();
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [onReach, disabled]);

  return (
    <>
      {loading ? (
        <div role="status" className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Memuat data berikutnya…
        </div>
      ) : null}
      <div ref={ref} aria-hidden="true" className="h-px" />
    </>
  );
}
