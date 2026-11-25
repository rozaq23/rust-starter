import { createFileRoute, redirect } from "@tanstack/react-router";

import { getToken } from "@/lib/token";
import { LoginPage } from "@/modules/core/login/login-page";
import { parseTemplateParam } from "@/lib/random-template";
import { LOGIN_TEMPLATES } from "@/modules/core/login/login-templates";

export const Route = createFileRoute("/")({
    // `?template=N` (1-10) pins one layout for review; anything else is dropped.
    validateSearch: (search: Record<string, unknown>): { template?: number } => {
        const index = parseTemplateParam(search.template, LOGIN_TEMPLATES.length);
        return index === undefined ? {} : { template: index + 1 };
    },
    beforeLoad: () => {
        // Already signed in → skip the login page.
        if (getToken()) {
            throw redirect({ to: "/dashboard" });
        }
    },
    component: LoginRoute,
});

function LoginRoute() {
    const { template } = Route.useSearch();
    return <LoginPage templateParam={template} />;
}
