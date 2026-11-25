import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

export function ThemeModeToggle() {
    const { setTheme, resolvedTheme } = useTheme();

    const handleThemeToggle = () => {
        const newMode = resolvedTheme === "dark" ? "light" : "dark";

        if (!document.startViewTransition) {
            setTheme(newMode);
            return;
        }

        document.startViewTransition(() => {
            setTheme(newMode);
        });
    };

    return (
        <Button
            variant="secondary"
            size="icon"
            className="group/toggle size-8"
            onClick={handleThemeToggle}
        >
            <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
            <span className="sr-only">Toggle theme</span>
        </Button>
    );
}
