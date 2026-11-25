import { createFileRoute } from "@tanstack/react-router";

import { parseTemplateParam } from "@/lib/random-template";
import { WelcomePage } from "@/modules/core/dashboard/welcome-page";
import { WELCOME_TEMPLATES } from "@/modules/core/dashboard/welcome-templates";

// Full dashboard is parked in dashboard-home.tsx; swap DashboardHome back in to restore it.
export const Route = createFileRoute("/_app/dashboard/")({
  // `?template=N` pins one welcome layout for review; anything else is dropped.
  validateSearch: (search: Record<string, unknown>): { template?: number } => {
    const index = parseTemplateParam(search.template, WELCOME_TEMPLATES.length);
    return index === undefined ? {} : { template: index + 1 };
  },
  component: DashboardRoute,
});

function DashboardRoute() {
  const { template } = Route.useSearch();
  return <WelcomePage templateParam={template} />;
}
