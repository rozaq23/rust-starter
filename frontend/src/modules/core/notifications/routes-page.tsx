import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Route as RouteIcon } from "lucide-react";
import { toast } from "sonner";

import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { $api } from "@/lib/api";
import { PERMISSIONS } from "@/lib/rbac";
import { cn, rangeKeys } from "@/lib/utils";

import type { AddressResponse } from "@/bindings/AddressResponse";
import type { EventRoutes } from "@/bindings/EventRoutes";
import { ChannelIcon, CHANNELS, errorText } from "./notify-shared";

// The first part of an event key; modules added later get their own heading by key.
const MODULES: Record<string, string> = { core: "Core System" };

/** Notifikasi › Aturan: for each team event, the addresses it goes to. */
export function RoutesPage() {
  const events = $api.useQuery("get", "/api/internal/notify/events");
  const addresses = $api.useQuery("get", "/api/internal/notify/addresses");
  const modules = [...new Set((events.data ?? []).map((e) => e.module))];
  const loading = events.isLoading || addresses.isLoading;

  return (
    <PageContainer
      pageTitle="Aturan"
      pageDescription="Kejadian yang dilaporkan modul dan ke alamat mana masing-masing dikirim. Notifikasi pribadi (kata sandi, peran) selalu ke penggunanya sendiri dan tidak diatur di sini."
    >
      {loading ? (
        <div className="grid gap-3">
          {rangeKeys(3, "sk").map((k) => (
            <Skeleton key={k} className="h-16 w-full" />
          ))}
        </div>
      ) : (addresses.data ?? []).length === 0 ? (
        <EmptyState
          icon={RouteIcon}
          title="Belum ada alamat"
          description="Tambahkan alamat dulu (grup Telegram, grup WhatsApp, atau email), lalu pilih kejadiannya di sini."
          action={
            <Button asChild>
              <Link to="/core/notifications/addresses">Ke halaman Alamat</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6">
          {modules.map((module) => (
            <Card key={module} className="gap-0 py-0 shadow-(--shadow-card)">
              <CardHeader className="border-b py-4 [.border-b]:pb-4">
                <CardTitle className="text-sm">{MODULES[module] ?? module}</CardTitle>
              </CardHeader>
              <CardContent className="grid divide-y p-0">
                {(events.data ?? [])
                  .filter((e) => e.module === module)
                  .map((e) => (
                    <EventRow key={e.key} event={e} addresses={addresses.data ?? []} />
                  ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

function EventRow({ event, addresses }: { event: EventRoutes; addresses: AddressResponse[] }) {
  const queryClient = useQueryClient();
  const { can } = useMe();
  const canUpdate = can(PERMISSIONS.NOTIFY_ROUTES_UPDATE);
  const save = $api.useMutation("put", "/api/internal/notify/events/{key}");
  const chosen = addresses.filter((a) => event.addressIds.includes(a.id));

  // Saves at once, like a switch: one click is one change.
  const toggle = (id: string) => {
    const next = event.addressIds.includes(id)
      ? event.addressIds.filter((x) => x !== id)
      : [...event.addressIds, id];
    save.mutate(
      { params: { path: { key: event.key } }, body: { addressIds: next } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/notify/events"] });
          void queryClient.invalidateQueries({ queryKey: ["get", "/api/internal/notify/addresses"] });
        },
        onError: (e: unknown) => toast.error(errorText(e, "Gagal menyimpan aturan.")),
      },
    );
  };

  return (
    <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:items-center">
      <div className="grid min-w-0 gap-0.5">
        <span className="font-medium">{event.description}</span>
        <code className="truncate text-xs text-muted-foreground">{event.key}</code>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
        {chosen.length === 0 && <span className="text-sm text-muted-foreground">Tidak dikirim ke mana pun</span>}
        {chosen.map((a) => (
          <Badge key={a.id} variant="outline" className={cn(!a.active && "opacity-60")}>
            {CHANNELS[a.channel]?.label}: {a.name}
            {!a.active && " (mati)"}
          </Badge>
        ))}
        {canUpdate && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" disabled={save.isPending}>
                Atur <ChevronsUpDown className="size-3.5 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="end">
              <Command>
                <CommandInput placeholder="Cari alamat…" />
                <CommandList>
                  <CommandEmpty>Tidak ada yang cocok.</CommandEmpty>
                  <CommandGroup>
                    {addresses.map((a) => (
                      <CommandItem key={a.id} value={`${a.name} ${a.target}`} onSelect={() => toggle(a.id)}>
                        <ChannelIcon channel={a.channel} className="size-6" />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate">{a.name}</span>
                          <span className="truncate text-xs text-muted-foreground">{a.target}</span>
                        </span>
                        <Check className={cn("size-4", event.addressIds.includes(a.id) ? "opacity-100" : "opacity-0")} />
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}
