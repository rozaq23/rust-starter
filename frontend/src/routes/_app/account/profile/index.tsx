import { createFileRoute } from "@tanstack/react-router";

import { PageContainer } from "@/components/layout/page-container";
import { ProfileCard } from "@/modules/core/account/profile-card";

/** `/account/profile` — name, display name and photo. */
export const Route = createFileRoute("/_app/account/profile/")({
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <PageContainer pageTitle="Profil" pageDescription="Identitas Anda di aplikasi.">
      <ProfileCard />
    </PageContainer>
  );
}
