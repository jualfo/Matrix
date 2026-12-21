"use client";
import { useRouter } from "next/navigation";
import { Globe, Lock, PlugZap } from "lucide-react";
import { ProviderStatus } from "@/components/arc/provider-status/provider-status";
import type { ProviderStatusItem } from "@/components/arc/provider-status/provider-status-types";

const ICON = { Web: <Globe />, Puerto: <PlugZap />, SSL: <Lock /> } as Record<string, React.ReactNode>;

/** Panel de estado de los monitores: se refresca cada minuto, al ritmo del cron. */
export function MonitorStatus({ monitors }: { monitors: Omit<ProviderStatusItem, "mark">[] }) {
  const router = useRouter();
  return (
    <ProviderStatus
      title="Estado"
      nameLabel="Monitor"
      providers={monitors.map((m) => ({ ...m, mark: ICON[m.detail?.split(" · ")[0] ?? ""] }))}
      refreshInterval={60_000}
      onRefresh={async () => router.refresh()}
      onOpenIncident={(m) => router.push(`/infra/monitores/${m.id}`)}
      footnote="Con las comprobaciones de los últimos 30 días: disponibilidad = comprobaciones correctas; latencia = mediana de las últimas 50."
    />
  );
}
