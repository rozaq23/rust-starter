import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save, UserRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/field-label";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";
import { AvatarPanel } from "@/modules/core/account/avatar-card";

/** Trim; empty → null so the backend clears the value. */
const orNull = (s: string): string | null => (s.trim() === "" ? null : s.trim());

/** Self-service identity (T9.9): photo beside the names. */
export function ProfileCard() {
  const queryClient = useQueryClient();
  const profile = $api.useQuery("get", "/api/me/profile");
  const update = $api.useMutation("patch", "/api/me/profile");

  const [displayName, setDisplayName] = useState<string | null>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    if (profile.data) {
      setDisplayName(profile.data.displayName ?? "");
      setName(profile.data.name);
    }
  }, [profile.data]);

  // Matches the 2–50 bound the API enforces (S1), so the button blocks a request that would 422.
  const nameValid = name.trim().length >= 2 && name.trim().length <= 50;

  const handleSave = () => {
    update.mutate(
      { body: { name: name.trim(), displayName: orNull(displayName ?? "") } },
      {
        onSuccess: () => {
          toast.success("Profil disimpan.");
          void queryClient.invalidateQueries({ queryKey: ["get", "/api/me/profile"] });
        },
        onError: (e: unknown) =>
          toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal menyimpan profil."),
      },
    );
  };

  return (
    <SectionCard
      icon={UserRound}
      title="Identitas"
      bodyClassName="grid items-start gap-6 p-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]"
    >
      <AvatarPanel />

      <div className="space-y-4 lg:border-l lg:pl-6">
        {(profile.isLoading || displayName === null) &&
          rangeKeys(3, "sk").map((k) => <Skeleton key={k} className="h-10 w-full" />)}

        {profile.data && displayName !== null && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                {/* UpdateProfileDto marks `name` optional, but this screen always sends it. */}
                <Label htmlFor="nama-resmi">
                  Nama Resmi <RequiredMark />
                </Label>
                <Input id="nama-resmi" value={name} onChange={(e) => setName(e.target.value)} />
                <p className="text-xs text-muted-foreground">
                  Tercetak di dokumen seperti Purchase Order. Dokumen yang sudah terbit tidak ikut berubah.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="displayName">Nama tampilan {/* opsional */}</Label>
                <Input
                  id="displayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="mis. Johnny"
                />
                <p className="text-xs text-muted-foreground">Nama sapaan di aplikasi. Boleh kosong.</p>
              </div>
            </div>

            <div className="space-y-1.5 sm:max-w-[calc(50%-0.5rem)]">
              {/* selalu terisi: a server-supplied identity, disabled and never part of the PATCH. */}
              <Label htmlFor="email-akun">Email {/* selalu terisi */}</Label>
              <Input id="email-akun" value={profile.data.email} disabled readOnly />
            </div>

            <Button onClick={handleSave} disabled={update.isPending || !nameValid}>
              <Save className="size-4" /> Simpan profil
            </Button>
          </>
        )}
      </div>
    </SectionCard>
  );
}
