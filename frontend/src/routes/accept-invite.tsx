import { createFileRoute } from "@tanstack/react-router";

import { AcceptInvitePage } from "@/modules/core/login/password-pages";

export const Route = createFileRoute("/accept-invite")({
  validateSearch: (search: Record<string, unknown>): { token: string } => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  component: function AcceptInviteRoute() {
    const { token } = Route.useSearch();
    return <AcceptInvitePage token={token} />;
  },
});
