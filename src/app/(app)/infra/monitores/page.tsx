import Link from "next/link";
import { asc, gte } from "drizzle-orm";
import { buildUptime } from "@/lib/infra/uptime";
import { UptimeStatus } from "@/components/arc/blocks/uptime-status/uptime-status";
import { Activity, Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { toggleMonitor } from "@/lib/actions/infra";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { StatusDot } from "@/components/infra/status-dot";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Monitoreo" };

const KIND = { http: "Web", tcp: "Puerto", ssl: "SSL" } as const;

export default async function MonitorsPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const monitors = await db()
    .select()
    .from(schema.monitors)
    .orderBy(asc(schema.monitors.name));
  const active = monitors.filter((m) => m.enabled);
  const checks = active.length
    ? await db()
        .select({
          monitorId: schema.monitorChecks.monitorId,
          ok: schema.monitorChecks.ok,
          latencyMs: schema.monitorChecks.latencyMs,
          error: schema.monitorChecks.error,
          createdAt: schema.monitorChecks.createdAt,
        })
        .from(schema.monitorChecks)
        .where(
          gte(
            schema.monitorChecks.createdAt,
            new Date(new Date().getTime() - 90 * 86_400_000),
          ),
        )
    : [];
  const uptime = active.length ? buildUptime(active, checks) : null;
  return (
    <>
      <PageHeader
        title="Monitoreo"
        description="Si algo se cae dos veces seguidas te llega una alerta (en Matrix, por correo y al webhook si lo configuras)."
        actions={
          <Button asChild>
            <Link href="/infra/monitores/nuevo">
              <Plus /> Nuevo monitor
            </Link>
          </Button>
        }
      />
      {monitors.length === 0 ? (
        <EmptyState icon={Activity} title="Sin monitores" />
      ) : (
        <div className="grid gap-4">
          {uptime && <UptimeStatus {...uptime} />}
          <Card className="divide-y divide-border">
            {monitors.map((m) => (
              <div key={m.id} className="flex items-center gap-3 p-3">
                <StatusDot status={m.enabled ? m.status : "unknown"} />
                <Link
                  href={`/infra/monitores/${m.id}`}
                  className="min-w-0 flex-1"
                >
                  <p className="truncate text-[13px] font-medium">{m.name}</p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    {KIND[m.kind]} · {m.target}
                  </p>
                </Link>
                <span className="hidden text-xs text-muted-foreground sm:block">
                  {m.lastError && m.status !== "up"
                    ? m.lastError
                    : m.lastLatencyMs != null
                      ? `${m.lastLatencyMs} ms`
                      : ""}
                </span>
                <span className="hidden w-24 text-right text-[11px] text-muted-foreground md:block">
                  {m.lastCheckAt ? timeAgo(m.lastCheckAt) : "—"}
                </span>
                <form action={toggleMonitor}>
                  <input type="hidden" name="id" value={m.id} />
                  <Button size="sm" variant="ghost">
                    {m.enabled ? "Pausar" : "Activar"}
                  </Button>
                </form>
              </div>
            ))}
          </Card>
        </div>
      )}
    </>
  );
}
