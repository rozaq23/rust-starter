import { useSettings } from "@/contexts/settings-context";
import { Badge } from "@/components/ui/badge";

export function SiteFooter() {
  const { settings } = useSettings();

  return (
    <footer className="mt-auto border-t bg-background">
      <div className="flex flex-col items-center justify-between gap-4 py-5 md:h-16 md:flex-row md:py-0 px-4">
        <div className="flex flex-col items-center gap-4 px-8 md:flex-row md:gap-2 md:px-0">
          <p className="text-center text-sm leading-loose text-muted-foreground md:text-left">
            {settings?.app_name || "App"}. Hak cipta &copy; {new Date().getFullYear()}.
          </p>
        </div>
        <Badge variant="outline" className="font-mono text-muted-foreground opacity-70">
          v{settings?.app_version || "2.1.0"}
        </Badge>
      </div>
    </footer>
  );
}
