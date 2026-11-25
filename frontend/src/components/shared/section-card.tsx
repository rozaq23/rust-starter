import { HintTip } from "@/components/shared/hint-tip";
import { cn } from "@/lib/utils";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A titled section card: one header row, then the body — see admin.md § SectionCard. */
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
    <section id={id} className={cn("overflow-hidden supports-[overflow:clip]:overflow-clip rounded-xl border bg-card shadow-sm", className)}>
      <div className="flex items-center gap-2.5 border-b px-4 py-2.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-3.5" />
        </span>
        <h3 className="min-w-0 truncate text-sm font-semibold tracking-tight">{title}</h3>
        {desc ? (
          <HintTip hint={desc} label={`Penjelasan ${title}`} />
        ) : null}
        {action ? <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}
