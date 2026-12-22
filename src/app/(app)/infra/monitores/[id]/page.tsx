import { Latency } from "@/components/infra/latency";
import { DeleteForm } from "@/components/ui/confirm-delete";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { RefreshCw } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checkMonitorNow, deleteMonitor } from "@/lib/actions/infra";
import { infraLookups, monitorHistory, uptime } from "@/lib/infra/queries";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MonitorForm } from "@/components/infra/forms";
import { StatusDot, UptimeBar } from "@/components/infra/status-dot";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function MonitorPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const [m] = await db().select().from(schema.monitors).where(eq(schema.monitors.id, (await params).id)).limit(1);
  if (!m) notFound();
  const [checks, lookups] = await Promise.all([monitorHistory(m.id, 90), infraLookups()]);
  const up = uptime(checks);
  const avg = checks.filter((c) => c.ok && c.latencyMs != null);
  const avgMs = avg.length ? Math.round(avg.reduce((n, c) => n + (c.latencyMs ?? 0), 0) / avg.length) : null;
  return (
    <>
      <PageHeader
        title={m.name}
        description={m.target}
        actions={
          <form action={checkMonitorNow}>
            <input type="hidden" name="id" value={m.id} />
            <Button variant="outline">
              <RefreshCw /> Comprobar ahora
            </Button>
          </form>
        }
      />
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
          <Card className="min-w-0 p-2.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Estado</p>
            <p className="mt-2 flex items-center gap-1.5 text-sm sm:text-base font-semibold">
              <StatusDot status={m.status} /> {m.status === "up" ? "Funcionando" : m.status === "down" ? "Caído" : "Sin datos"}
            </p>
          </Card>
          <Card className="min-w-0 p-2.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Disponibilidad</p>
            <p className="mt-2 text-base sm:text-lg font-semibold tabular-nums">{up != null ? `${up}%` : "—"}</p>
          </Card>
          <Card className="min-w-0 p-2.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Respuesta media</p>
            <p className="mt-2 text-base sm:text-lg font-semibold tabular-nums">{avgMs != null ? `${avgMs} ms` : "—"}</p>
          </Card>
          <Card className="min-w-0 p-2.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Última revisión</p>
            <p className="mt-2 text-base sm:text-lg font-semibold">{m.lastCheckAt ? timeAgo(m.lastCheckAt) : "—"}</p>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Historial</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <UptimeBar checks={checks} />
            <Latency data={avg.map(c => c.latencyMs!).reverse()} labels={avg.map(c => c.createdAt.toLocaleString("es-DO", { timeZone:"America/Santo_Domingo", dateStyle:"short", timeStyle:"short" })).reverse()} />
            {m.lastError && m.status !== "up" && <p className="text-xs text-destructive">Último error: {m.lastError}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Configuración</CardTitle>
          </CardHeader>
          <CardContent>
            <MonitorForm monitor={m} lookups={lookups} />
            <DeleteForm title="Eliminar monitor" action={deleteMonitor} className="mt-4 border-t border-border pt-3">
              <input type="hidden" name="id" value={m.id} />
              <Button variant="ghost" size="sm" className="text-destructive">
                Eliminar monitor
              </Button>
            </DeleteForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
