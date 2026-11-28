import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Save } from "lucide-react";
import { toast } from "sonner";

import type { Profile } from "@/bindings/Profile";
import { submitHandler, useAppForm } from "@/components/form";
import { SectionCard } from "@/components/shared/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";
import { rangeKeys } from "@/lib/utils";

/** Where chat notifications reach me: WhatsApp number and Telegram chat id. */
export function ContactsCard() {
  const profile = $api.useQuery("get", "/api/internal/me/profile");

  return (
    <SectionCard icon={MessageCircle} title="Kontak notifikasi">
      {profile.data ? (
        <ContactsForm profile={profile.data} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rangeKeys(2, "sk").map((k) => (
            <Skeleton key={k} className="h-10 w-full" />
          ))}
        </div>
      )}
    </SectionCard>
  );
}

/** Rendered once the profile is loaded, so the fields start with the saved values. */
function ContactsForm({ profile }: { profile: Profile }) {
  const queryClient = useQueryClient();
  const save = $api.useMutation("put", "/api/internal/me/contacts");
  const form = useAppForm({
    defaultValues: { whatsappNumber: profile.whatsappNumber ?? "", telegramChatId: profile.telegramChatId ?? "" },
    onSubmit: async ({ value }) => {
      try {
        await save.mutateAsync({ body: value });
      } catch (e) {
        toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal menyimpan kontak.");
        return;
      }
      toast.success("Kontak notifikasi disimpan.");
      void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/me/profile"] });
    },
  });

  return (
    <form noValidate onSubmit={submitHandler(form)} className="grid gap-4 md:grid-cols-2">
      <form.AppField name="whatsappNumber">
        {(f) => (
          <f.TextField
            label="Nomor WhatsApp"
            inputMode="tel"
            placeholder="6281234567890"
            description="Dengan kode negara, tanpa 0 di depan. Kosongkan bila tidak mau."
          />
        )}
      </form.AppField>
      <form.AppField name="telegramChatId">
        {(f) => (
          <f.TextField
            label="Chat ID Telegram"
            inputMode="numeric"
            placeholder="123456789"
            description="Kirim pesan ke bot aplikasi lebih dulu, lalu cari ID Anda lewat @userinfobot."
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton className="justify-self-start md:col-span-2">
          <Save className="mr-2 size-4" /> {save.isPending ? "Menyimpan…" : "Simpan kontak"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
