import { createFileRoute } from "@tanstack/react-router";

import { ShieldAlert } from "lucide-react";

import { PageContainer } from "@/components/layout/page-container";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { $api } from "@/lib/api";
import { ChangePasswordCard } from "@/modules/core/account/change-password-card";
import { SessionsCard } from "@/modules/core/account/sessions-card";
import { TwoFactorCard } from "@/modules/core/account/two-factor-card";

/** `/account/security` — password, two-factor authentication and active sessions. */
export const Route = createFileRoute("/_app/account/security/")({
  component: SecurityPage,
});

function SecurityPage() {
  const profile = $api.useQuery("get", "/api/internal/me/profile");
  return (
    <PageContainer pageTitle="Keamanan" pageDescription="Password, verifikasi dua langkah, dan sesi login.">
      <div className="flex flex-col gap-4">
        {profile.data?.mfaSetupRequired && (
          <Alert variant="warning">
            <ShieldAlert />
            <AlertTitle>Verifikasi dua langkah wajib</AlertTitle>
            <AlertDescription>Aktifkan 2FA di bawah ini untuk dapat menggunakan bagian lain aplikasi.</AlertDescription>
          </Alert>
        )}
        <ChangePasswordCard />
        <TwoFactorCard />
        <SessionsCard />
      </div>
    </PageContainer>
  );
}
