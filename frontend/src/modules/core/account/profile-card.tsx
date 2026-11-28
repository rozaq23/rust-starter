import { toast } from "sonner";
import { z } from "zod";
import { Save, UserRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import type { Profile } from "@/bindings/Profile";
import { submitHandler, useAppForm } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";
import { AvatarPanel } from "@/modules/core/account/avatar-card";

/** Trim; empty → null so the backend clears the value. */
const orNull = (s: string): string | null => (s.trim() === "" ? null : s.trim());

// Matches the 2–50 bound the API enforces (S1), so a request that would 422 is stopped here.
const schema = z.object({
  name: z.string().trim().min(2, "Nama resmi minimal 2 karakter.").max(50, "Nama resmi maksimal 50 karakter."),
  displayName: z.string(),
});

/** Self-service identity (T9.9): photo beside the names. */
export function ProfileCard() {
  const profile = $api.useQuery("get", "/api/internal/me/profile");

  return (
    <SectionCard
      icon={UserRound}
      title="Identitas"
      bodyClassName="grid items-start gap-6 p-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]"
    >
      <AvatarPanel />

      <div className="space-y-4 lg:border-l lg:pl-6">
        {profile.data ? (
          <ProfileForm profile={profile.data} />
        ) : (
          rangeKeys(3, "sk").map((k) => <Skeleton key={k} className="h-10 w-full" />)
        )}
      </div>
    </SectionCard>
  );
}

/** Rendered once the profile is loaded, so the fields start with the saved values. */
function ProfileForm({ profile }: { profile: Profile }) {
  const queryClient = useQueryClient();
  const update = $api.useMutation("patch", "/api/internal/me/profile");
  const form = useAppForm({
    defaultValues: { name: profile.name, displayName: profile.displayName ?? "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync({ body: { name: value.name.trim(), displayName: orNull(value.displayName) } });
      } catch (e) {
        toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal menyimpan profil.");
        return;
      }
      toast.success("Profil disimpan.");
      void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/me/profile"] });
    },
  });

  return (
    <form noValidate onSubmit={submitHandler(form)} className="space-y-4">
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {/* UpdateProfileDto marks `name` optional, but this screen always sends it. */}
        <form.AppField name="name">
          {(f) => (
            <f.TextField
              label="Nama Resmi"
              required
              description="Tercetak di dokumen seperti Purchase Order. Dokumen yang sudah terbit tidak ikut berubah."
            />
          )}
        </form.AppField>
        <form.AppField name="displayName">
          {(f) => (
            <f.TextField label="Nama tampilan" placeholder="mis. Johnny" description="Nama sapaan di aplikasi. Boleh kosong." />
          )}
        </form.AppField>
      </div>

      <div className="space-y-1.5 sm:max-w-[calc(50%-0.5rem)]">
        {/* A server-supplied identity, disabled and never part of the PATCH. */}
        <Label htmlFor="email-akun">Email</Label>
        <Input id="email-akun" value={profile.email} disabled readOnly />
      </div>

      <form.AppForm>
        <form.SubmitButton>
          <Save className="size-4" /> Simpan profil
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
