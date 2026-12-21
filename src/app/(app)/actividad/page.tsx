import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { activityFeed } from "@/lib/queries";
import { ENTITY_LABELS } from "@/lib/activity";
import { PageHeader } from "@/components/ui/page-header";
import { toActivityEntries } from "@/lib/activity-view";
import { LiveActivity } from "@/components/activity/live-activity";

export const metadata = { title: "Actividad" };
const PAGE = 50;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ tipo?: string; antes?: string }> }) {
  await requireUser();
  const { tipo, antes } = await searchParams;
  const entityType = tipo && tipo in ENTITY_LABELS ? tipo : undefined;
  const before = antes ? Number(antes) || undefined : undefined;
  const items = await activityFeed({ entityType, before, limit: PAGE });
  const last = items.at(-1)?.activity.id;
  return (
    <>
      <PageHeader
        title={entityType ? `Actividad · ${ENTITY_LABELS[entityType]}` : "Actividad"}
        description="Registro inmutable de accesos, cambios y acciones sensibles."
      />
      <div className="grid gap-2">
          <LiveActivity key={`${tipo}-${antes}`} items={toActivityEntries(items, ENTITY_LABELS)} entityType={entityType} live={!before} />
          {items.length === PAGE && last && (
            <Link
              href={`/actividad?${new URLSearchParams({ ...(entityType ? { tipo: entityType } : {}), antes: String(last) })}`}
              className="mt-2 block text-center text-xs text-muted-foreground hover:text-foreground"
            >
              Cargar más antiguos
            </Link>
          )}
      </div>
    </>
  );
}
