import { createFileRoute } from "@tanstack/react-router";

import { ForgotPasswordPage } from "@/modules/core/login/password-pages";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});
