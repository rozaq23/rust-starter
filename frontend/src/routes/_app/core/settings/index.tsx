import { createFileRoute, redirect } from "@tanstack/react-router";

/** `/core/settings` opens the first group. */
export const Route = createFileRoute("/_app/core/settings/")({
  beforeLoad: () => {
    throw redirect({ to: "/core/settings/$section", params: { section: "general" }, replace: true });
  },
});
