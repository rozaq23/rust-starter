import { CircleCheck, Clock, KeyRound, ShieldAlert, ShieldCheck, TriangleAlert, UserRoundCog } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Line = { icon: LucideIcon; title: string; text: string; warn?: string };

const num = (v: unknown) => (v === "" || v === undefined ? null : Number(v));

/**
 * Pengaturan › Keamanan's drafts read back as the policy people live with, in plain words,
 * with a warning on the values that leave accounts exposed.
 */
export function SecuritySummary({
  sessionDays,
  impersonationMinutes,
  maxAttempts,
  lockoutMinutes,
  require2fa,
}: {
  sessionDays: unknown;
  impersonationMinutes: unknown;
  maxAttempts: unknown;
  lockoutMinutes: unknown;
  require2fa: unknown;
}) {
  const days = num(sessionDays);
  const imp = num(impersonationMinutes);
  const tries = num(maxAttempts);
  const lock = num(lockoutMinutes);
  // Worst case for someone guessing one account's password: a full batch every lockout.
  const perDay = tries && lock ? Math.floor((24 * 60) / lock) * tries : null;

  const lines: Line[] = [
    {
      icon: Clock,
      title: "Sesi login",
      text: days ? `Pengguna tetap masuk selama ${days} hari tanpa login ulang.` : "Isi lama sesi.",
      warn: days && days > 90 ? "Lebih dari 90 hari: perangkat yang hilang tetap masuk lama." : undefined,
    },
    {
      icon: UserRoundCog,
      title: "Masuk sebagai pengguna lain",
      text: imp ? `Berakhir otomatis setelah ${imp} menit.` : "Isi lama impersonation.",
    },
    {
      icon: KeyRound,
      title: "Salah password",
      text:
        tries && lock
          ? `Salah ${tries} kali, akun dikunci ${lock} menit. Paling banyak ${perDay?.toLocaleString("id-ID")} tebakan per akun sehari.`
          : "Isi batas percobaan dan lama kunci.",
      warn: perDay && perDay > 1000 ? "Lebih dari 1.000 tebakan sehari: naikkan lama kunci." : undefined,
    },
    {
      icon: require2fa === "off" ? ShieldAlert : ShieldCheck,
      title: "Verifikasi dua langkah",
      text:
        require2fa === "all"
          ? "Wajib untuk semua pengguna."
          : require2fa === "super_admin"
            ? "Wajib untuk super admin; pengguna lain boleh memilih."
            : "Tidak wajib; setiap pengguna boleh memilih.",
      warn: require2fa === "off" ? "Akun admin hanya dilindungi password." : undefined,
    },
  ];
  const warnings = lines.filter((l) => l.warn).length;

  return (
    <Card className="gap-0 py-0 shadow-(--shadow-card) xl:sticky xl:top-20">
      <CardHeader className="border-b py-4 [.border-b]:pb-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          {warnings ? (
            <TriangleAlert className="size-4 text-warning" />
          ) : (
            <CircleCheck className="size-4 text-success" />
          )}
          {warnings ? `${warnings} hal perlu dicek` : "Kebijakan ini aman"}
        </CardTitle>
        <CardDescription className="text-xs">Yang dialami pengguna dengan nilai di samping.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y">
          {lines.map(({ icon: Icon, title, text, warn }) => (
            <li key={title} className="flex gap-3 px-5 py-3.5">
              <Icon className={cn("mt-0.5 size-4 shrink-0", warn ? "text-warning" : "text-muted-foreground")} />
              <div className="grid gap-0.5">
                <p className="text-sm font-medium">{title}</p>
                <p className="text-xs text-muted-foreground">{text}</p>
                {warn && <p className="text-xs text-warning">{warn}</p>}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
