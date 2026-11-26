import { createFileRoute } from "@tanstack/react-router";

import { PageContainer } from "@/components/layout/page-container";
import { ContactsCard } from "@/modules/core/account/contacts-card";
import { ProfileCard } from "@/modules/core/account/profile-card";

/** `/account/profile` — name, display name, photo and notification contacts. */
export const Route = createFileRoute("/_app/account/profile/")({
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <PageContainer pageTitle="Profil" pageDescription="Identitas Anda di aplikasi.">
      <div className="flex flex-col gap-4">
        <ProfileCard />
        <ContactsCard />
      </div>
    </PageContainer>
  );
}
