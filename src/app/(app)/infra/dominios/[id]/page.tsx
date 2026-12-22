import { DeleteForm } from "@/components/ui/confirm-delete";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { deleteDomain, recheckDomain } from "@/lib/actions/infra";
import { dnsHints } from "@/lib/infra/checks";
import { infraLookups } from "@/lib/infra/queries";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DomainForm } from "@/components/infra/forms";
import { daysLeft, formatDate, timeAgo } from "@/lib/utils";
import { DNS_TYPES, godaddyStatus, listRecords, recordKey } from "@/lib/dns/godaddy";
import { dnsHistory } from "@/lib/dns/history";
import { DnsZone } from "@/components/dns/zone";
import { DomainCheck } from "@/components/infra/domain-check";
import { DataTable } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function DomainPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const [d] = await db().select().from(schema.domains).where(eq(schema.domains.id, (await params).id)).limit(1);
  if (!d) notFound();
  const [lookups, server] = await Promise.all([
    infraLookups(),
    d.serverId ? db().select().from(schema.servers).where(eq(schema.servers.id, d.serverId)).limit(1) : Promise.resolve([]),
  ]);
  const snap = d.dnsSnapshot ?? {};
  const hints = d.dnsSnapshot ? await dnsHints(d.name, snap) : [];
  const srv = server[0];
  if (srv && /^\d+\.\d+\.\d+\.\d+$/.test(srv.host)) {
    const points = (snap.A ?? []).includes(srv.host);
    hints.unshift(points ? { ok: true, text: `Apunta a ${srv.name} (${srv.host})` } : { ok: false, text: `No apunta a ${srv.name} (${srv.host}); resuelve a ${(snap.A ?? []).join(", ") || "nada"}` });
  }
  const sslDays = d.sslExpiresAt ? daysLeft(d.sslExpiresAt) : null;
  const gd = await godaddyStatus();
  // Un subdominio se gestiona dentro de la zona de su dominio registrado.
  const root = d.parentId ? ((await db().select().from(schema.domains).where(eq(schema.domains.id, d.parentId)).limit(1))[0] ?? null) : null;
  const zoneDomain = root ?? d;
  const rel = root ? d.name.slice(0, -(root.name.length + 1)) : null;
  let zone: { records: Awaited<ReturnType<typeof listRecords>>; error: null } | { records: null; error: string } | null = null;
  if (gd.connected) {
    try {
      const all = await listRecords(zoneDomain.name);
      zone = { records: rel ? all.filter((r) => r.name === rel || r.name.endsWith(`.${rel}`)) : all, error: null };
    } catch (e) {
      zone = { records: null, error: e instanceof Error ? e.message : "No se pudo leer la zona" };
    }
  }
  const history = zone?.records ? await dnsHistory(zoneDomain.id) : [];

  return (
    <>
      <PageHeader
        title={d.name}
        description={d.lastCheckAt ? `Revisado ${timeAgo(d.lastCheckAt)}` : "Sin revisar"}
        actions={
          <>
            <form action={recheckDomain}>
              <input type="hidden" name="id" value={d.id} />
              <Button variant="outline">
                <RefreshCw /> Revisar ahora
              </Button>
            </form>
            <Button asChild variant="outline">
              <a href={`https://${d.name}`} target="_blank" rel="noreferrer">
                Abrir web
              </a>
            </Button>
          </>
        }
      />
      {zone?.records && (
        <div className="mb-4">
          {root && (
            <p className="mb-2 text-xs text-muted-foreground">
              Subdominio de{" "}
              <Link href={`/infra/dominios/${root.id}`} className="underline">
                {root.name}
              </Link>
              : aquí ves y editas solo sus registros dentro de esa zona.
            </p>
          )}
          <DnsZone
            domainId={zoneDomain.id}
            domain={d.name}
            defaultName={rel ?? undefined}
            records={zone.records.map((r) => ({ type: r.type, name: r.name, data: r.data, ttl: r.ttl, priority: r.priority, key: recordKey(r), editable: (DNS_TYPES as readonly string[]).includes(r.type) }))}
            history={history.map((h) => ({ at: h.at, by: h.by, action: h.action, count: h.records.length }))}
          />
        </div>
      )}
      {zone?.error && <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">GoDaddy: {zone.error}</p>}
      {!gd.connected && (
        <p className="mb-4 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">
          Para editar los DNS desde aquí, conecta GoDaddy en{" "}
          <Link href="/infra/dominios" className="underline">
            Dominios y DNS
          </Link>
          .
        </p>
      )}
      {srv && /^\d+\.\d+\.\d+\.\d+$/.test(srv.host) && (
        <div className="mb-4">
          <DomainCheck domain={d.name} serverName={srv.name} serverIp={srv.host} subdomain={!!d.parentId} />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Lo que ve internet ahora</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable>
              <tbody>
                {Object.entries(snap).map(([type, values]) => (
                  <tr key={type} className="border-b border-border last:border-0">
                    <td className="w-24 py-1.5 align-top font-mono text-xs text-muted-foreground">{type}</td>
                    <td className="py-1.5 font-mono text-xs break-all">{values.length ? values.map((v) => <div key={v}>{v}</div>) : <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </CardContent>
        </Card>
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Diagnóstico</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1.5">
              {hints.map((h) => (
                <p key={h.text} className="flex items-start gap-2 text-[13px]">
                  {h.ok ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" /> : <XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />}
                  {h.text}
                </p>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Certificado SSL</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1 text-[13px]">
              {d.sslError ? <p className="text-destructive">{d.sslError}</p> : null}
              {d.sslExpiresAt && (
                <>
                  <p>Emisor: {d.sslIssuer}</p>
                  <p className={sslDays != null && sslDays < 14 ? "text-warning" : ""}>
                    Vence {formatDate(d.sslExpiresAt)} ({sslDays} días)
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Datos</CardTitle>
          </CardHeader>
          <CardContent>
            <DomainForm domain={d} lookups={lookups} />
            <DeleteForm title="Quitar dominio" action={deleteDomain} className="mt-4 border-t border-border pt-3">
              <input type="hidden" name="id" value={d.id} />
              <Button variant="ghost" size="sm" className="text-destructive">
                Quitar de Matrix
              </Button>
            </DeleteForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
