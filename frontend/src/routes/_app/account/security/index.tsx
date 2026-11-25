import { createFileRoute } from "@tanstack/react-router";

import { PageContainer } from "@/components/layout/page-container";
import { ChangePasswordCard } from "@/modules/core/account/change-password-card";
import { SessionsCard } from "@/modules/core/account/sessions-card";
import { TwoFactorCard } from "@/modules/core/account/two-factor-card";

/** `/account/security` — password, two-factor authentication and active sessions. */
export const Route = createFileRoute("/_app/account/security/")({
  component: SecurityPage,
});

function SecurityPage() {
  return (
    <PageContainer pageTitle="Keamanan" pageDescription="Password, verifikasi dua langkah, dan sesi login.">
      <div className="flex flex-col gap-4">
        <ChangePasswordCard />
        <TwoFactorCard />
        <SessionsCard />
      </div>
    </PageContainer>
  );
}
