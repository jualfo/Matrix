import Link from "next/link";
import { asc } from "drizzle-orm";
import { Plus, Server } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { StatusDot } from "@/components/infra/status-dot";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Servidores" };

export default async function ServersPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const d = db();
  const [servers, monitors] = await Promise.all([d.select().from(schema.servers).orderBy(asc(schema.servers.name)), d.select().from(schema.monitors)]);
  return (
    <>
      <PageHeader
        title="Servidores"
        actions={
          <Button asChild>
            <Link href="/infra/servidores/nuevo">
              <Plus /> Añadir servidor
            </Link>
          </Button>
        }
      />
      {servers.length === 0 ? (
        <EmptyState icon={Server} title="Sin servidores" description="Añade tu VPS de Hostinger o tu servidor WHM para abrir su terminal y vigilarlo." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {servers.map((s) => {
            const ms = monitors.filter((m) => m.serverId === s.id && m.enabled);
            const status = ms.some((m) => m.status === "down") ? "down" : ms.some((m) => m.status === "up") ? "up" : "unknown";
            return (
              <Link key={s.id} href={`/infra/servidores/${s.id}`}>
                <Card className="grid gap-2 p-4 hover:bg-accent/40">
                  <div className="flex items-center gap-2">
                    <StatusDot status={status} />
                    <span className="font-medium">{s.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{s.provider}</span>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground">
                    {s.username}@{s.host}:{s.port}
                  </p>
                  <p className="text-xs text-muted-foreground">{s.os ?? "—"}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
