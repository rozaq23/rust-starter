import { HintTip } from "@/components/shared/hint-tip";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Marks a field the API refuses to accept empty. */
export function RequiredMark() {
  return (
    <span className="ml-0.5 text-destructive" title="Wajib diisi">
      *<span className="sr-only">Wajib diisi</span>
    </span>
  );
}

/** Label with an optional `(?)` tooltip. */
export function FieldLabel({
  htmlFor,
  children,
  hint,
  className,
  required,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  hint?: string;
  /** For callers that need the label to participate in their own layout (e.g. a label-left row). */
  className?: string;
  /** Appends the red asterisk. Optional fields render no marker at all — nothing to opt into. */
  required?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {children}
        {required && <RequiredMark />}
      </Label>
      {hint && (
        <HintTip hint={hint} />
      )}
    </div>
  );
}
