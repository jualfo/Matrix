import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Globe, Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { daysLeft, daysUntil, formatDate } from "@/lib/utils";
import { godaddyStatus } from "@/lib/dns/godaddy";
import { GodaddyCard } from "@/components/dns/provider";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Dominios" };

export default async function DomainsPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const gd = await godaddyStatus();
  const rows = await db()
    .select({ d: schema.domains, project: schema.projects.name, server: schema.servers.name })
    .from(schema.domains)
    .leftJoin(schema.projects, eq(schema.domains.projectId, schema.projects.id))
    .leftJoin(schema.servers, eq(schema.domains.serverId, schema.servers.id))
    .orderBy(asc(schema.domains.name));
  return (
    <>
      <PageHeader
        title="Dominios y DNS"
        description="Se revisan solos cada día: DNS, SSL y vencimiento."
        actions={
          <Button asChild>
            <Link href="/infra/dominios/nuevo">
              <Plus /> Añadir dominio
            </Link>
          </Button>
        }
      />
      <GodaddyCard status={gd} />
      {rows.length === 0 ? (
        <EmptyState icon={Globe} title="Sin dominios" />
      ) : (
        <Card className="divide-y divide-border">
          {[...rows]
            .sort((a, b) => {
              const key = (r: (typeof rows)[number]) => (r.d.parentId ? `${rows.find((x) => x.d.id === r.d.parentId)?.d.name ?? ""}\u0001${r.d.name}` : r.d.name);
              return key(a).localeCompare(key(b));
            })
            .map(({ d, project, server }) => {
            const ssl = d.sslExpiresAt ? daysLeft(d.sslExpiresAt) : null;
            const exp = daysUntil(d.expiresAt);
            return (
              <Link key={d.id} href={`/infra/dominios/${d.id}`} className="grid grid-cols-[1fr_auto] items-center gap-2 p-3 hover:bg-accent/40 xl:grid-cols-[minmax(0,1fr)_10rem_10rem_8rem]">
                <div className={`min-w-0 ${d.parentId ? "border-l border-border pl-4" : ""}`}>
                  <p className="text-[13px] font-medium">{d.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{[project, server, d.registrar].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <span className="hidden font-mono text-xs text-muted-foreground xl:block">{d.dnsSnapshot?.A?.[0] ?? d.dnsSnapshot?.CNAME?.[0] ?? "sin A"}</span>
                <span className="hidden xl:block">
                  {d.sslError ? (
                    <Badge tone="danger">SSL con error</Badge>
                  ) : ssl == null ? (
                    <Badge>Sin revisar</Badge>
                  ) : (
                    <Badge tone={ssl < 14 ? "warning" : "success"}>SSL {ssl} días</Badge>
                  )}
                </span>
                <span className={`text-right text-xs ${exp != null && exp < 30 ? "text-warning" : "text-muted-foreground"}`}>{d.expiresAt ? `Vence ${formatDate(d.expiresAt)}` : ""}</span>
              </Link>
            );
          })}
        </Card>
      )}
    </>
  );
}
