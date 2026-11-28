import { CircleCheck, Lock, LockOpen, Server, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/contexts/settings-context";
import { cn } from "@/lib/utils";

type Check = { icon: LucideIcon; text: string; warn?: boolean };

const SECURITY: Record<string, string> = { starttls: "STARTTLS", tls: "TLS/SSL" };
// The port each mode is normally served on; another one usually means a typo.
const USUAL_PORT: Record<string, number> = { starttls: 587, tls: 465 };

/**
 * Pengaturan › Email's drafts as the recipient and the mail server meet them: the message in an
 * inbox (sender name and address), the route it takes, warnings for settings that fail or leak,
 * and the test-email button (`action`), which sends with the saved values.
 */
export function EmailPreview({
  host,
  port,
  security,
  fromAddress,
  fromName,
  action,
}: {
  host: string;
  port: unknown;
  security: string;
  fromAddress: string;
  fromName: string;
  action?: React.ReactNode;
}) {
  const { settings } = useSettings();
  const name = fromName.trim() || settings.app_name;
  const usesServerConfig = !host.trim();
  const portNumber = Number(port);

  const checks: Check[] = usesServerConfig
    ? [{ icon: Server, text: "Host kosong: email dikirim lewat mailer di konfigurasi server (config/*.yaml)." }]
    : [
        security === "none"
          ? { icon: LockOpen, warn: true, text: "Tanpa enkripsi: password SMTP dan isi email lewat jaringan tanpa dilindungi." }
          : { icon: Lock, text: `Lewat ${host.trim()}:${port || "?"}, terenkripsi ${SECURITY[security] ?? security}.` },
        ...(USUAL_PORT[security] && portNumber && portNumber !== USUAL_PORT[security]
          ? [{
              icon: TriangleAlert,
              warn: true,
              text: `${SECURITY[security]} biasanya memakai port ${USUAL_PORT[security]}, bukan ${portNumber}. Cek petunjuk penyedia email.`,
            }]
          : []),
        ...(fromAddress.trim()
          ? []
          : [{ icon: TriangleAlert, warn: true, text: "Alamat pengirim wajib diisi bila host SMTP diisi." }]),
      ];
  const warnings = checks.filter((c) => c.warn).length;
  const address = fromAddress.trim() || (usesServerConfig ? "alamat dari konfigurasi server" : "alamat belum diisi");

  return (
    <Card className="gap-0 py-0 shadow-(--shadow-card) xl:sticky xl:top-20">
      <CardHeader className="border-b py-4 [.border-b]:pb-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          {warnings ? (
            <TriangleAlert className="size-4 text-warning" />
          ) : (
            <CircleCheck className="size-4 text-success" />
          )}
          {warnings ? `${warnings} hal perlu dicek` : "Siap mengirim"}
        </CardTitle>
        <CardDescription className="text-xs">Begini email dari aplikasi sampai di penerima.</CardDescription>
      </CardHeader>

      <CardContent className="grid gap-4 p-5">
        {/* One message in the recipient's inbox: what they see before opening it. */}
        <div className="overflow-hidden rounded-md border bg-background">
          <div className="border-b bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">Kotak masuk</div>
          <div className="flex gap-3 px-3 py-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-(--radius-pill) bg-primary text-sm font-semibold text-primary-foreground">
              {name.charAt(0).toUpperCase()}
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <div className="flex items-baseline gap-2">
                <span className="truncate text-sm font-semibold">{name}</span>
                <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">baru saja</span>
              </div>
              <span className={cn("truncate text-xs", fromAddress.trim() || usesServerConfig ? "text-muted-foreground" : "text-warning")}>
                {address}
              </span>
              <span className="truncate text-sm">Atur ulang kata sandi {settings.app_name}</span>
              <span className="truncate text-xs text-muted-foreground">
                Kami menerima permintaan untuk mengatur ulang kata sandi akun {settings.app_name} Anda.
              </span>
            </div>
          </div>
        </div>

        <ul className="grid gap-2.5">
          {checks.map(({ icon: Icon, text, warn }) => (
            <li key={text} className="flex gap-2.5 text-xs">
              <Icon className={cn("mt-px size-3.5 shrink-0", warn ? "text-warning" : "text-muted-foreground")} />
              <span className={warn ? "text-foreground" : "text-muted-foreground"}>{text}</span>
            </li>
          ))}
        </ul>

        {action && <div className="grid gap-2 border-t pt-4">{action}</div>}
      </CardContent>
    </Card>
  );
}
