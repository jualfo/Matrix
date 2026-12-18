import Link from "next/link";
import { eq, inArray, or } from "drizzle-orm";
import { Plus, Terminal } from "lucide-react";
import { db, schema } from "@/db";
import { getProjectBySlug } from "@/lib/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OpenTerminalButton } from "@/components/infra/terminal-dock";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/infra/status-dot";
import { daysLeft } from "@/lib/utils";

export default async function ProjectInfra({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const d = db();
  const domains = await d
    .select()
    .from(schema.domains)
    .where(p.domain ? or(eq(schema.domains.projectId, p.id), eq(schema.domains.name, p.domain.replace(/^www\./, ""))) : eq(schema.domains.projectId, p.id));
  const serverIds = [...new Set(domains.map((x) => x.serverId).filter(Boolean) as string[])];
  const [servers, monitors] = await Promise.all([
    serverIds.length ? d.select().from(schema.servers).where(inArray(schema.servers.id, serverIds)) : Promise.resolve([]),
    d.select().from(schema.monitors).where(eq(schema.monitors.projectId, p.id)),
  ]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Dominios</CardTitle>
          <Button asChild size="sm" variant="outline">
            <Link href={`/infra/dominios/nuevo?proyecto=${p.id}`}>
              <Plus /> Dominio
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-1">
          {domains.map((x) => {
            const ssl = x.sslExpiresAt ? daysLeft(x.sslExpiresAt) : null;
            return (
              <Link key={x.id} href={`/infra/dominios/${x.id}`} className="flex items-center gap-2 text-[13px] hover:underline">
                {x.name}
                <span className="ml-auto font-mono text-[11px] text-muted-foreground">{x.dnsSnapshot?.A?.[0]}</span>
                {ssl != null && <Badge tone={ssl < 14 ? "warning" : "success"}>SSL {ssl}d</Badge>}
              </Link>
            );
          })}
          {!domains.length && <p className="text-xs text-muted-foreground">Ninguno.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Servidores</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1">
          {servers.map((s) => (
            <div key={s.id} className="flex items-center gap-2 text-[13px]">
              <Link href={`/infra/servidores/${s.id}`} className="hover:underline">
                {s.name}
              </Link>
              <span className="font-mono text-[11px] text-muted-foreground">{s.host}</span>
              <OpenTerminalButton serverId={s.id} className="ml-auto border-transparent">
                <Terminal className="size-3.5" /> Terminal
              </OpenTerminalButton>
            </div>
          ))}
          {!servers.length && <p className="text-xs text-muted-foreground">Vincula el dominio a un servidor para verlo aquí.</p>}
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Monitores</CardTitle>
          <Button asChild size="sm" variant="outline">
            <Link href="/infra/monitores/nuevo">
              <Plus /> Monitor
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-1">
          {monitors.map((m) => (
            <Link key={m.id} href={`/infra/monitores/${m.id}`} className="flex items-center gap-2 text-[13px] hover:underline">
              <StatusDot status={m.enabled ? m.status : "unknown"} /> {m.name}
              <span className="ml-auto text-xs text-muted-foreground">{m.lastLatencyMs != null ? `${m.lastLatencyMs} ms` : "—"}</span>
            </Link>
          ))}
          {!monitors.length && <p className="text-xs text-muted-foreground">Ninguno.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
