import { DeleteForm } from "@/components/ui/confirm-delete";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ExternalLink, Pencil, Terminal } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { deleteServer } from "@/lib/actions/infra";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OpenTerminalButton } from "@/components/infra/terminal-dock";
import { StatusDot } from "@/components/infra/status-dot";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function ServerPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const id = (await params).id;
  const d = db();
  const [s] = await d.select().from(schema.servers).where(eq(schema.servers.id, id)).limit(1);
  if (!s) notFound();
  const [monitors, domains, sessions] = await Promise.all([
    d.select().from(schema.monitors).where(eq(schema.monitors.serverId, id)),
    d.select().from(schema.domains).where(eq(schema.domains.serverId, id)),
    d
      .select({ t: schema.terminalSessions, name: schema.users.name })
      .from(schema.terminalSessions)
      .leftJoin(schema.users, eq(schema.terminalSessions.userId, schema.users.id))
      .where(eq(schema.terminalSessions.serverId, id))
      .orderBy(desc(schema.terminalSessions.createdAt))
      .limit(10),
  ]);
  return (
    <>
      <PageHeader
        title={s.name}
        description={`${s.username}@${s.host}:${s.port} · ${s.os ?? s.provider ?? ""}`}
        actions={
          <>
            {s.panelUrl && (
              <Button asChild variant="outline">
                <a href={s.panelUrl} target="_blank" rel="noreferrer">
                  <ExternalLink /> Panel
                </a>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href={`/infra/servidores/${s.id}/editar`}>
                <Pencil /> Editar
              </Link>
            </Button>
            <OpenTerminalButton serverId={s.id} className="h-9 border-transparent bg-primary px-4 text-sm text-primary-foreground hover:bg-primary/90">
              <Terminal className="size-4" /> Abrir terminal
            </OpenTerminalButton>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monitores</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            {monitors.map((m) => (
              <Link key={m.id} href={`/infra/monitores/${m.id}`} className="flex items-center gap-2 text-[13px] hover:underline">
                <StatusDot status={m.status} /> {m.name}
                <span className="ml-auto text-xs text-muted-foreground">{m.lastLatencyMs != null ? `${m.lastLatencyMs} ms` : "—"}</span>
              </Link>
            ))}
            {!monitors.length && <p className="text-xs text-muted-foreground">Sin monitores.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Dominios alojados</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            {domains.map((x) => (
              <Link key={x.id} href={`/infra/dominios/${x.id}`} className="text-[13px] hover:underline">
                {x.name}
              </Link>
            ))}
            {!domains.length && <p className="text-xs text-muted-foreground">Ninguno vinculado.</p>}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sesiones de terminal</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1 text-[13px]">
            {sessions.map(({ t, name }) => (
              <p key={t.id} className="flex flex-wrap gap-2">
                <span>{name}</span>
                <span className="text-muted-foreground">{t.startedAt ? `entró ${timeAgo(t.startedAt)}` : "no llegó a conectar"}</span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">{t.ip}</span>
              </p>
            ))}
            {!sessions.length && <p className="text-xs text-muted-foreground">Nadie ha abierto la terminal todavía.</p>}
            {s.hostFingerprint && <p className="pt-2 font-mono text-[11px] text-muted-foreground">Huella del host: {s.hostFingerprint}</p>}
          </CardContent>
        </Card>
        <Card className="border-destructive/40 lg:col-span-2">
          <CardContent className="flex flex-wrap items-center gap-3 pt-4">
            <p className="text-xs text-muted-foreground">Quitar el servidor de Matrix no toca el servidor real. La credencial queda en el Vault.</p>
            <DeleteForm title="Eliminar servidor de Matrix" action={deleteServer} className="ml-auto">
              <input type="hidden" name="id" value={s.id} />
              <Button variant="ghost" size="sm" className="text-destructive">
                Quitar servidor
              </Button>
            </DeleteForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
