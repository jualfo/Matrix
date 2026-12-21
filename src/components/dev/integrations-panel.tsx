"use client";
import { useRouter } from "next/navigation";
import { Integrations, type IntegrationItem } from "@/components/arc/blocks/integrations/integrations";
import { disconnectIntegration } from "@/lib/actions/dev";

export function IntegrationsPanel({ items, categories }: { items: IntegrationItem[]; categories: { id: string; label: string }[] }) {
  const router = useRouter();
  return (
    <Integrations
      items={items}
      categories={categories}
      onDisconnect={async (id) => {
        await disconnectIntegration(id);
        router.refresh();
      }}
      // OAuth (/api/…) sale de la app; el resto navega dentro.
      onNavigate={(href) => (href.startsWith("/api/") ? window.location.assign(href) : router.push(href))}
    />
  );
}
