import { createFileRoute } from "@tanstack/react-router";

import { ShieldAlert } from "lucide-react";

import { PageContainer } from "@/components/layout/page-container";
import { $api } from "@/lib/api";
import { ChangePasswordCard } from "@/modules/core/account/change-password-card";
import { SessionsCard } from "@/modules/core/account/sessions-card";
import { TwoFactorCard } from "@/modules/core/account/two-factor-card";

/** `/account/security` — password, two-factor authentication and active sessions. */
export const Route = createFileRoute("/_app/account/security/")({
  component: SecurityPage,
});

function SecurityPage() {
  const profile = $api.useQuery("get", "/api/me/profile");
  return (
    <PageContainer pageTitle="Keamanan" pageDescription="Password, verifikasi dua langkah, dan sesi login.">
      <div className="flex flex-col gap-4">
        {profile.data?.mfaSetupRequired && (
          <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold">Verifikasi dua langkah wajib</p>
              <p className="text-muted-foreground">
                Aktifkan 2FA di bawah ini untuk dapat menggunakan bagian lain aplikasi.
              </p>
            </div>
          </div>
        )}
        <ChangePasswordCard />
        <TwoFactorCard />
        <SessionsCard />
      </div>
    </PageContainer>
  );
}
