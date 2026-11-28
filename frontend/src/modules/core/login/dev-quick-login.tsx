import { useQuery } from "@tanstack/react-query";
import { Loader2, Zap } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { devLogin } from "@/lib/auth";
import { cn } from "@/lib/utils";

import type { UserInfo } from "@/bindings/UserInfo";

/**
 * One-click sign-in as any active user — development only.
 *
 * Backed by `/api/internal/dev/*`, which the backend registers only in development/test; anywhere
 * else that request 404s and this panel renders nothing.
 */
export function DevQuickLogin({
  className,
  disabled,
  onDone,
  onError,
}: {
  className?: string;
  disabled: boolean;
  onDone: (origin: HTMLElement) => void;
  onError: (error: unknown) => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const users = useQuery({
    queryKey: ["get", "/api/internal/dev/users"],
    // Raw fetch: a 404 here is the normal production answer, not an error to surface.
    queryFn: async () => {
      const res = await globalThis.fetch("/api/internal/dev/users");
      return res.ok ? ((await res.json()) as UserInfo[]) : [];
    },
    retry: false,
    staleTime: Infinity,
  });

  if (!users.data?.length) return null;

  const pick = async (userId: string, origin: HTMLElement) => {
    setPending(userId);
    try {
      await devLogin(userId);
      onDone(origin);
    } catch (error) {
      onError(error);
    } finally {
      setPending(null);
    }
  };

  return (
    <div className={cn("login-rise flex flex-col gap-2 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 p-2.5", className)}>
      <div className="flex items-center gap-1.5 text-xs font-bold text-warning">
        <Zap className="size-3" />
        Login cepat, khusus development
      </div>
      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
        {users.data.map((user) => (
          <Button
            key={user.id}
            type="button"
            variant="ghost"
            disabled={disabled || pending !== null}
            onClick={(e) => void pick(user.id, e.currentTarget)}
            className="h-auto justify-start gap-2.5 rounded-lg px-2 py-1.5 text-left font-normal hover:bg-amber-500/10 motion-safe:hover:scale-100 motion-safe:active:scale-100"
          >
            <Avatar className="size-7">
              <AvatarFallback className="text-[10px] font-bold">
                {(user.name || user.email).slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="truncate text-[13px] font-semibold">{user.name}</span>
              <span className="truncate text-[11px] text-muted-foreground">{user.email}</span>
            </span>
            {pending === user.id ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : (
              user.role && (
                <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {user.role}
                </span>
              )
            )}
          </Button>
        ))}
      </div>
    </div>
  );
}

