import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

/** Past this many pixels of scroll the way back up is worth a button. */
const SHOW_AFTER_PX = 600;

/** This close to the bottom the button would sit on the page's last action. */
const HIDE_NEAR_BOTTOM_PX = 160;

/** The page scrolls inside the sidebar inset, not the window. */
const scrollRoot = () => document.querySelector<HTMLElement>('[data-slot="sidebar-inset"]') ?? document.documentElement;

/** Shown past the first screens, hidden again near the bottom of the page. */
export function backToTopShown(scrollTop: number, scrollHeight: number, clientHeight: number): boolean {
  return scrollTop > SHOW_AFTER_PX && scrollHeight - clientHeight - scrollTop > HIDE_NEAR_BOTTOM_PX;
}

/** A round button, bottom right, that scrolls the page back to the top. */
export function BackToTop() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const root = scrollRoot();
      setShown(backToTopShown(root.scrollTop, root.scrollHeight, root.clientHeight));
    };
    onScroll();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  if (!shown) return null;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <Button
      size="icon"
      aria-label="Kembali ke atas"
      title="Kembali ke atas"
      // Above the phone's bottom nav; on desktop it sits in the corner.
      className="fixed right-4 bottom-20 z-40 size-10 rounded-full shadow-md md:right-6 md:bottom-6"
      onClick={() => scrollRoot().scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" })}
    >
      <ArrowUp className="size-4" />
    </Button>
  );
}
