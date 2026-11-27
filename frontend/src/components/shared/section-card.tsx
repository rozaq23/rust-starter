import { HintTip } from "@/components/shared/hint-tip";
import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A titled section card: one header row, then the body. */
export function SectionCard({
  id,
  icon: Icon,
  title,
  desc,
  action,
  className,
  bodyClassName,
  children,
}: {
  /** Anchor target for in-page navigation. */
  id?: string;
  icon: LucideIcon;
  title: string;
  /** The long, unchanging explanation — hidden behind the `?` icon. */
  desc?: string;
  /** Ujung kanan baris kepala: badge status, hitungan, tombol kecil. */
  action?: ReactNode;
  className?: string;
  /** Replaces the body padding/spacing when needed (e.g. `p-0` for a table flush to the edge). */
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={cn("overflow-hidden supports-[overflow:clip]:overflow-clip rounded-lg border bg-card shadow-(--shadow-card)", className)}>
      <div className="flex min-h-12 items-center gap-2 border-b px-4 py-2">
        <Icon className="size-4 shrink-0 text-primary" />
        <h3 className="min-w-0 truncate text-[0.9375rem] font-bold tracking-tight">{title}</h3>
        {desc ? (
          <HintTip hint={desc} label={`Penjelasan ${title}`} />
        ) : null}
        {action ? <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}
