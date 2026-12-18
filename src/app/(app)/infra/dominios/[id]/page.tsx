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

export default async function DomainPage({ params }: { params: Promise<{ id: string }> }) {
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
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Registros DNS</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-[13px]">
              <tbody>
                {Object.entries(snap).map(([type, values]) => (
                  <tr key={type} className="border-b border-border last:border-0">
                    <td className="w-24 py-1.5 align-top font-mono text-xs text-muted-foreground">{type}</td>
                    <td className="py-1.5 font-mono text-xs break-all">{values.length ? values.map((v) => <div key={v}>{v}</div>) : <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
            <form action={deleteDomain} className="mt-4 border-t border-border pt-3">
              <input type="hidden" name="id" value={d.id} />
              <Button variant="ghost" size="sm" className="text-destructive">
                Quitar de Matrix
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
