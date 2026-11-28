import { CircleCheck, Cloud, FileUp, HardDrive, Lock, LockOpen, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Check = { icon: LucideIcon; text: string; warn?: boolean };

const PLACES: { driver: string; icon: LucideIcon; name: string; detail: string }[] = [
  { driver: "local", icon: HardDrive, name: "Disk server", detail: "folder storage/" },
  { driver: "s3", icon: Cloud, name: "S3", detail: "bucket di cloud" },
];

/**
 * Pengaturan › Storage's drafts as uploads will meet them: which place new files go to, what
 * is missing or unsafe in the S3 settings, then the connection test (`action`) and, as
 * `children`, how many files sit where.
 */
export function StoragePreview({
  driver,
  maxUploadMb,
  endpoint,
  region,
  bucket,
  accessKey,
  hasSecret,
  action,
  children,
}: {
  driver: string;
  maxUploadMb: unknown;
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  /** A secret key is saved, or one is typed in the draft. */
  hasSecret: boolean;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const s3 = driver === "s3";
  const url = endpoint.trim();
  const checks: Check[] = s3
    ? [
        ...(url.startsWith("http://")
          ? [{
              icon: LockOpen,
              warn: true,
              text: "Endpoint tanpa HTTPS: kunci akses dan file lewat jaringan tanpa enkripsi. Pakai hanya untuk server di jaringan sendiri.",
            }]
          : bucket.trim()
            ? [{
                icon: Lock,
                text: `Ke bucket ${bucket.trim()} di ${url ? url.replace(/^https:\/\//, "") : "AWS S3"}${region.trim() ? `, region ${region.trim()}` : ""}.`,
              }]
            : []),
        ...[
          !bucket.trim() && "Isi nama bucket.",
          !accessKey.trim() && "Isi access key ID.",
          !hasSecret && "Isi secret access key.",
        ]
          .filter((t): t is string => Boolean(t))
          .map((text) => ({ icon: TriangleAlert, warn: true, text })),
      ]
    : [{ icon: HardDrive, text: "File disimpan di folder storage/ di server. Pastikan folder ini ikut dicadangkan." }];
  if (Number(maxUploadMb) > 0) checks.push({ icon: FileUp, text: `Satu file paling besar ${Number(maxUploadMb)} MB.` });
  const warnings = checks.filter((c) => c.warn).length;

  return (
    <Card className="gap-0 py-0 shadow-(--shadow-card) xl:sticky xl:top-20">
      <CardHeader className="border-b py-4 [.border-b]:pb-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          {warnings ? (
            <TriangleAlert className="size-4 text-warning" />
          ) : (
            <CircleCheck className="size-4 text-success" />
          )}
          {warnings ? `${warnings} hal perlu dicek` : "Siap menyimpan"}
        </CardTitle>
        <CardDescription className="text-xs">Ke mana file yang diunggah di Media disimpan.</CardDescription>
      </CardHeader>

      <CardContent className="grid gap-4 p-5">
        {/* The two places a file can live; the drafted one is where uploads go from now on. */}
        <div className="grid grid-cols-2 gap-2">
          {PLACES.map(({ driver: d, icon: Icon, name, detail }) => {
            const active = d === driver;
            return (
              <div
                key={d}
                className={cn(
                  "grid gap-1 rounded-md border p-3",
                  active ? "border-primary bg-primary/10" : "bg-muted/30 text-muted-foreground",
                )}
              >
                <Icon className={cn("size-5", active && "text-primary")} />
                <span className={cn("text-sm font-medium", active && "text-foreground")}>{name}</span>
                <span className="text-[11px] text-muted-foreground">{active ? "File baru ke sini" : detail}</span>
              </div>
            );
          })}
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
        {children}
      </CardContent>
    </Card>
  );
}
