import Link from "next/link";
import { asc } from "drizzle-orm";
import { Terminal } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { TerminalTabs } from "@/components/infra/terminal-view";

export const metadata = { title: "Terminal" };

export default async function TerminalPage({ searchParams }: { searchParams: Promise<{ servidor?: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "infra.terminal")) return <EmptyState icon={Terminal} title="Sin acceso a la terminal" description="Solo el Owner y los Admin." />;
  const servers = await db().select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host }).from(schema.servers).orderBy(asc(schema.servers.name));
  const { servidor } = await searchParams;
  return (
    <>
      <PageHeader title="Terminal" description="SSH a tus servidores. Cada sesión pide 2FA reciente, queda registrada y pide confirmación ante comandos peligrosos." />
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
        <TerminalTabs servers={servers} initial={servers.some((s) => s.id === servidor) ? servidor : undefined} />
      )}
    </>
  );
}
