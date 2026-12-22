import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { DevTools } from "@/components/casa/tools";
import { HaError, haEvents, haServicesFull, haStatus } from "@/lib/ha/client";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Herramientas · Casa" };

export default async function ToolsPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  const st = await haStatus();
  let services: Awaited<ReturnType<typeof haServicesFull>> = [];
  let events: Awaited<ReturnType<typeof haEvents>> = [];
  let error: string | null = null;
  if (st.connected) {
    try {
      [services, events] = await Promise.all([haServicesFull(), haEvents()]);
    } catch (e) {
      error = e instanceof HaError ? e.message : "No se pudo leer Home Assistant";
    }
  }
  return (
    <>
      <PageHeader title="Herramientas" description="Las herramientas para desarrolladores de Home Assistant: ejecutar cualquier acción, probar plantillas, lanzar eventos y fijar estados." />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <NeedHa>
        <DevTools
          services={services.map((d) => ({
            domain: d.domain,
            services: Object.entries(d.services).map(([name, s]) => ({
              name,
              title: s.name ?? name,
              description: s.description ?? "",
              target: !!s.target,
              response: !!s.response,
              fields: Object.entries(s.fields ?? {})
                .filter(([, f]) => f && typeof f === "object" && !("fields" in (f as object)))
                .map(([k, f]) => ({ key: k, name: f.name ?? k, description: f.description ?? "", required: !!f.required, example: f.example === undefined ? null : JSON.stringify(f.example) })),
            })),
          }))}
          events={events.map((e) => e.event).sort()}
        />
      </NeedHa>
    </>
  );
}
