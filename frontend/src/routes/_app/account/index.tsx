import { createFileRoute } from "@tanstack/react-router";

import { AccountHubPage } from "@/modules/core/account/account-hub-page";

/** `/account` — the mobile "Saya" hub. */
export const Route = createFileRoute("/_app/account/")({
  component: AccountHubPage,
});
