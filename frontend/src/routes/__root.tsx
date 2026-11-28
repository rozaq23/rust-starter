import { createRootRouteWithContext, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/themes/theme-provider";
import { ActiveThemeProvider } from "@/components/themes/active-theme";
import { SettingsProvider } from "@/contexts/settings-context";

import type { QueryClient } from "@tanstack/react-query";

/** Router context shared with every route's `beforeLoad` (see main.tsx). */
export interface RouterContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
	component: () => (
		<SettingsProvider>
			<ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
				<ActiveThemeProvider>
					<TooltipProvider>
						{/* Every motion animation follows the OS reduced-motion setting. */}
						<MotionConfig reducedMotion="user">
							<RouteLoader />
							<Outlet />
						</MotionConfig>
						<Toaster position="top-right" closeButton duration={4000} />
					</TooltipProvider>
				</ActiveThemeProvider>
			</ThemeProvider>
		</SettingsProvider>
	),
});

function RouteLoader() {
    const isLoading = useRouterState({ select: (s) => s.status === "pending" });
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        let interval: ReturnType<typeof setInterval>;
        if (isLoading) {
            setProgress(5);
            interval = setInterval(() => {
                setProgress((prev) => (prev >= 90 ? prev : prev + Math.random() * 10));
            }, 300);
        } else {
            setProgress(100);
            const timeout = setTimeout(() => setProgress(0), 400);
            return () => clearTimeout(timeout);
        }
        return () => clearInterval(interval);
    }, [isLoading]);

    if (progress === 0) return null;

    return (
        <div
            className="fixed top-0 left-0 h-[3px] bg-primary z-[9999] transition-all duration-300 ease-out shadow-[0_1px_3px_rgba(0,0,0,0.3)]"
            style={{ width: `${progress}%` }}
        >
            <div className="absolute right-0 h-full w-[100px] shadow-[0_0_10px_var(--primary),0_0_5px_var(--primary)] opacity-100 rotate-3 -translate-y-1" />
        </div>
    );
}
