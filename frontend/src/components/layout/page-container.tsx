import React from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Heading } from "@/components/ui/heading";
import { Skeleton } from "@/components/ui/skeleton";
import { useReadOnlyView } from "@/lib/read-only-view";

interface PageContainerProps {
    children?: React.ReactNode;
    scrollable?: boolean;
    isLoading?: boolean;
    access?: boolean;
    accessFallback?: React.ReactNode;
    pageTitle?: string;
    pageDescription?: string;
    pageHeaderAction?: React.ReactNode;
    backTo?: string;
    backTitle?: string;
    onBack?: (() => void) | boolean;
}

function PageSkeleton() {
    return (
        <div className="flex flex-1 flex-col gap-4 p-4 md:px-6">
            <div className="flex items-center justify-between">
                {/* `min-w-0` on the wrapper does the work: a flex item defaults to min-content width. */}
                <div className="min-w-0 flex-1">
                    <Skeleton className="mb-2 h-8 w-48 max-w-full" />
                    <Skeleton className="h-4 w-full max-w-96" />
                </div>
            </div>
            <Skeleton className="mt-6 h-40 w-full" />
            <Skeleton className="h-40 w-full" />
        </div>
    );
}

export function PageContainer({
    children,
    scrollable = true,
    isLoading = false,
    access = true,
    accessFallback,
    pageTitle,
    pageDescription,
    pageHeaderAction,
    backTo,
    backTitle,
    onBack,
}: PageContainerProps) {
    const readOnly = useReadOnlyView();
    if (readOnly) {
        backTo = undefined;
        onBack = undefined;
    }
    if (!access) {
        return (
            <div className="flex flex-1 items-center justify-center p-4 md:px-6">
                {accessFallback ?? (
                    <div className="text-muted-foreground text-center text-lg">
                        Anda tidak memiliki akses ke halaman ini.
                    </div>
                )}
            </div>
        );
    }

    const content = isLoading ? <PageSkeleton /> : children;

    if (scrollable) {
        return (
            <div className="flex min-w-0 flex-1 flex-col p-4 md:px-8 md:pt-7">
                {(pageTitle || pageHeaderAction || backTo || onBack) && (
                    // Stacked on phones: side by side, the action's width is taken out of the title's.
                    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                        <Heading
                            title={pageTitle ?? ""}
                            description={pageDescription ?? ""}
                            backTo={backTo}
                            backTitle={backTitle}
                            onBack={onBack}
                        />
                        {pageHeaderAction && <div className="shrink-0">{pageHeaderAction}</div>}
                    </div>
                )}
                {content}
            </div>
        );
    }

    return (
        <div className="flex min-w-0 flex-1 flex-col p-4 md:px-8 md:pt-7">
            {(pageTitle || pageHeaderAction || backTo || onBack) && (
                // Stacked on phones: side by side, the action's width comes out of the title's.
                <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                    <Heading
                        title={pageTitle ?? ""}
                        description={pageDescription ?? ""}
                        backTo={backTo}
                        backTitle={backTitle}
                        onBack={onBack}
                    />
                    {pageHeaderAction && <div className="shrink-0">{pageHeaderAction}</div>}
                </div>
            )}
            {content}
        </div>
    );
}
