import { Mail, MessageCircle, Send } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { ApiClientError } from "@/lib/api-error";
import { cn } from "@/lib/utils";

/** Mirror of `PROVIDERS` in src/models/notification_senders.rs. */
export const PROVIDERS = [
  { value: "telegram", channel: "telegram", label: "Telegram" },
  { value: "fonnte", channel: "whatsapp", label: "Fonnte" },
  { value: "meta", channel: "whatsapp", label: "Meta WhatsApp Cloud API" },
  { value: "gowa", channel: "whatsapp", label: "GOWA" },
  { value: "smtp", channel: "email", label: "Email (SMTP)" },
] as const;

export const CHANNELS: Record<string, { label: string; icon: LucideIcon }> = {
  telegram: { label: "Telegram", icon: Send },
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  email: { label: "Email", icon: Mail },
};

export const providerLabel = (p: string) => PROVIDERS.find((x) => x.value === p)?.label ?? p;

export const errorText = (e: unknown, fallback: string) => (e instanceof ApiClientError ? e.userMessage : fallback);

/** The channel's icon in a tinted tile. */
export function ChannelIcon({ channel, className }: { channel: string; className?: string }) {
  const Icon = CHANNELS[channel]?.icon ?? Send;
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary", className)}>
      <Icon className="size-4" />
    </span>
  );
}
