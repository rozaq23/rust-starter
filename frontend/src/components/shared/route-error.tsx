import { AlertTriangle } from "lucide-react";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

interface RouteErrorProps {
    error: Error;
}

export function RouteError({ error }: RouteErrorProps) {
    const router = useRouter();

    return (
        <div className="flex flex-1 flex-col items-center justify-center py-20 px-4">
            <div className="mb-4 rounded-full bg-destructive/10 p-4">
                <AlertTriangle className="h-10 w-10 text-destructive" />
            </div>
            <h2 className="text-xl font-semibold text-foreground mb-2">Terjadi Kesalahan</h2>
            <p className="text-sm text-muted-foreground max-w-md text-center mb-6">
                {error.message || "Halaman ini mengalami error. Silakan coba lagi."}
            </p>
            <Button
                variant="outline"
                onClick={() => router.invalidate()}
            >
                Coba Lagi
            </Button>
        </div>
    );
}
