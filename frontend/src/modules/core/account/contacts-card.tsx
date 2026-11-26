import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Save } from "lucide-react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { $api } from "@/lib/api";
import { ApiClientError } from "@/lib/api-error";

/** Where chat notifications reach me: WhatsApp number and Telegram chat id. */
export function ContactsCard() {
  const queryClient = useQueryClient();
  const profile = $api.useQuery("get", "/api/me/profile");
  const save = $api.useMutation("put", "/api/me/contacts");
  const [whatsapp, setWhatsapp] = useState("");
  const [telegram, setTelegram] = useState("");

  useEffect(() => {
    if (profile.data) {
      setWhatsapp(profile.data.whatsappNumber ?? "");
      setTelegram(profile.data.telegramChatId ?? "");
    }
  }, [profile.data]);

  const handleSave = () =>
    save.mutate(
      { body: { whatsappNumber: whatsapp, telegramChatId: telegram } },
      {
        onSuccess: () => {
          toast.success("Kontak notifikasi disimpan.");
          void queryClient.invalidateQueries({ queryKey: ["get", "/api/me/profile"] });
        },
        onError: (e: unknown) => toast.error(e instanceof ApiClientError ? e.userMessage : "Gagal menyimpan kontak."),
      },
    );

  return (
    <SectionCard icon={MessageCircle} title="Kontak notifikasi" bodyClassName="grid gap-4 p-4 md:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor="contact-whatsapp">Nomor WhatsApp</Label>
        <Input
          id="contact-whatsapp"
          inputMode="tel"
          placeholder="6281234567890"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">Dengan kode negara, tanpa 0 di depan. Kosongkan bila tidak mau.</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="contact-telegram">Chat ID Telegram</Label>
        <Input
          id="contact-telegram"
          inputMode="numeric"
          placeholder="123456789"
          value={telegram}
          onChange={(e) => setTelegram(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Kirim pesan ke bot aplikasi lebih dulu, lalu cari ID Anda lewat @userinfobot.
        </p>
      </div>
      <Button className="justify-self-start md:col-span-2" onClick={handleSave} disabled={save.isPending || profile.isLoading}>
        <Save className="mr-2 size-4" /> {save.isPending ? "Menyimpan…" : "Simpan kontak"}
      </Button>
    </SectionCard>
  );
}
