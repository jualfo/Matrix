import Link from "next/link";
import { asc, desc, isNull } from "drizzle-orm";
import { AlertTriangle, Globe, Plus, Server, ShieldCheck, Terminal } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/infra/status-dot";
import { daysLeft, daysUntil, timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Infraestructura" };

export default async function InfraPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const d = db();
  const [servers, monitors, domains, alerts] = await Promise.all([
    d.select().from(schema.servers).orderBy(asc(schema.servers.name)),
    d.select().from(schema.monitors).orderBy(asc(schema.monitors.name)),
    d.select().from(schema.domains).orderBy(asc(schema.domains.name)),
    d.select().from(schema.alerts).where(isNull(schema.alerts.readAt)).orderBy(desc(schema.alerts.id)).limit(8),
  ]);
  const down = monitors.filter((m) => m.enabled && m.status === "down");
  const sslSoon = domains.filter((x) => x.sslExpiresAt && daysLeft(x.sslExpiresAt) < 21);
  const domSoon = domains.filter((x) => (daysUntil(x.expiresAt) ?? 999) < 45);
  const stats = [
    { label: "Servidores", value: servers.length, icon: Server, href: "/infra/servidores" },
    { label: "Monitores caídos", value: down.length, icon: AlertTriangle, href: "/infra/monitores", danger: down.length > 0 },
    { label: "Dominios", value: domains.length, icon: Globe, href: "/infra/dominios" },
    { label: "SSL por vencer", value: sslSoon.length, icon: ShieldCheck, href: "/infra/dominios", danger: sslSoon.length > 0 },
  ];
  return (
    <>
      <PageHeader
        title="Infraestructura"
        description="Servidores, terminales, dominios, DNS, SSL y monitoreo."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/infra/terminal">
                <Terminal /> Terminal
              </Link>
            </Button>
            <Button asChild>
              <Link href="/infra/servidores/nuevo">
                <Plus /> Servidor
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <Link key={s.label} href={s.href}>
              <Card className="p-4 hover:bg-accent/40">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs">{s.label}</span>
                  <s.icon className={`size-4 ${s.danger ? "text-destructive" : ""}`} />
                </div>
                <p className={`mt-2 text-2xl font-semibold tabular-nums ${s.danger ? "text-destructive" : ""}`}>{s.value}</p>
              </Card>
            </Link>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Monitores</CardTitle>
              <Link href="/infra/monitores/nuevo" className="text-xs text-muted-foreground hover:text-foreground">
                Nuevo
              </Link>
            </CardHeader>
            <CardContent className="grid gap-1">
              {monitors.length === 0 && <p className="py-4 text-xs text-muted-foreground">Añade un dominio o un servidor y se crea su monitor.</p>}
              {monitors.map((m) => (
                <Link key={m.id} href={`/infra/monitores/${m.id}`} className="flex items-center gap-2 rounded-md px-1 py-1.5 text-[13px] hover:bg-accent/40">
                  <StatusDot status={m.enabled ? m.status : "unknown"} />
                  <span className="truncate">{m.name}</span>
                  <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                    {m.enabled ? (m.lastLatencyMs != null ? `${m.lastLatencyMs} ms` : "—") : "pausado"}
                  </span>
                </Link>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Alertas sin leer</CardTitle>
              <Link href="/infra/alertas" className="text-xs text-muted-foreground hover:text-foreground">
                Ver todas
              </Link>
            </CardHeader>
            <CardContent className="grid gap-1">
              {alerts.length === 0 && <p className="py-4 text-xs text-muted-foreground">Todo en orden.</p>}
              {alerts.map((a) => (
                <Link key={a.id} href={a.href ?? "/infra/alertas"} className="flex items-start gap-2 rounded-md px-1 py-1.5 text-[13px] hover:bg-accent/40">
                  <AlertTriangle className={`mt-0.5 size-3.5 shrink-0 ${a.severity === "critical" ? "text-destructive" : a.severity === "warning" ? "text-warning" : "text-sky-500"}`} />
                  <span className="min-w-0 flex-1 truncate">{a.title}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(a.createdAt)}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
          {domSoon.length > 0 && (
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Dominios por renovar</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1">
                {domSoon.map((x) => (
                  <Link key={x.id} href={`/infra/dominios/${x.id}`} className="flex items-center gap-2 text-[13px] hover:underline">
                    {x.name}
                    <span className="ml-auto text-xs text-warning">vence en {daysUntil(x.expiresAt)} días</span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
