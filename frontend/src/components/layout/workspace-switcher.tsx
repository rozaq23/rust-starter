import { Leaf } from "lucide-react";

import { useSettings } from "@/contexts/settings-context";

/** Brand block at the top of the mobile sidebar. */
export function WorkspaceSwitcher() {
  const { settings } = useSettings();
  return (
    <div className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left">
      {settings.logo_url ? (
        <img src={settings.logo_url} alt="" className="size-7 shrink-0 rounded-md object-cover" />
      ) : (
        <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm">
          <Leaf className="size-4" />
        </div>
      )}
      <div className="grid min-w-0 flex-1 leading-tight">
        <span className="truncate text-sm font-semibold">{settings.app_name}</span>
        <span className="truncate text-[10px] uppercase tracking-widest text-muted-foreground">Admin Panel</span>
      </div>
    </div>
  );
}
