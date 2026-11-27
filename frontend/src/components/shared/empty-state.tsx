import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
    icon: LucideIcon;
    title: string;
    description: string;
    action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
    return (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed bg-card px-6 py-10">
            <Icon className="size-6 text-primary" />
            <div className="grid gap-1">
                <h3 className="text-base font-bold text-foreground">{title}</h3>
                <p className="max-w-[56ch] text-sm text-muted-foreground">{description}</p>
            </div>
            {action && <div className="pt-1">{action}</div>}
        </div>
    );
}
