import Link from "next/link";
import { asc } from "drizzle-orm";
import { Server, Terminal } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OpenTerminalButton } from "@/components/infra/terminal-dock";
import { AutoOpen } from "./auto-open";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Terminal" };

export default async function TerminalPage({ searchParams }: { searchParams: Promise<{ servidor?: string }> }) {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  const { user } = await requireUser();
  if (!can(user.role, "infra.terminal")) return <EmptyState icon={Terminal} title="Sin acceso a la terminal" description="Solo el Owner y los Admin." />;
  const servers = await db().select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host, os: schema.servers.os }).from(schema.servers).orderBy(asc(schema.servers.name));
  const { servidor } = await searchParams;
  return (
    <>
      <PageHeader
        title="Terminal"
        description="Abre tantas terminales como quieras: se quedan en el panel de abajo mientras navegas por Matrix. Cada sesión pide 2FA reciente, queda registrada y pide confirmación ante comandos peligrosos."
      />
      {servidor && servers.some((s) => s.id === servidor) && <AutoOpen serverId={servidor} />}
      {servers.length === 0 ? (
        <EmptyState
          icon={Terminal}
          title="Primero añade un servidor"
          action={
            <Button asChild>
              <Link href="/infra/servidores/nuevo">Añadir servidor</Link>
            </Button>
          }
        />
      ) : (
        <Card className="divide-y divide-border">
          {servers.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 p-3 text-[13px]">
              <Server className="size-4 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">
                  {s.host}
                  {s.os ? ` · ${s.os}` : ""}
                </p>
              </div>
              <OpenTerminalButton serverId={s.id} />
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
