import { useEffect } from "react";

import { isFocusRoute, panelOpenFor } from "@/components/layout/focus-route";

interface ModulePanel {
  activeFromRoute: string | undefined;
  pathname: string;
  isMobile: boolean;
  setOpen: (open: boolean) => void;
  setActiveKey: (key: string) => void;
}

/** Opens the module panel for a module route and folds it on a project page. */
export function useModulePanel({ activeFromRoute, pathname, isMobile, setOpen, setActiveKey }: ModulePanel): void {
  const focus = isFocusRoute(pathname);
  // Keyed on module and focus, not path: a panel the user closed stays closed within its module.
  useEffect(() => {
    if (isMobile) return;
    if (activeFromRoute) setActiveKey(activeFromRoute);
    setOpen(panelOpenFor(activeFromRoute, focus));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the setters are stable
  }, [activeFromRoute, isMobile, focus]);
}
