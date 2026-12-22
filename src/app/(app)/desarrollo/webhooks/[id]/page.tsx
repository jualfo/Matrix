import { DeleteForm } from "@/components/ui/confirm-delete";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { deleteWebhook, pingWebhook, redeliver, toggleWebhook } from "@/lib/actions/dev";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function WebhookPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Desarrollo" />;
  await requireUser();
  const id = (await params).id;
  const [h] = await db().select().from(schema.webhooks).where(eq(schema.webhooks.id, id)).limit(1);
  if (!h) notFound();
  const deliveries = await db().select().from(schema.webhookDeliveries).where(eq(schema.webhookDeliveries.webhookId, id)).orderBy(desc(schema.webhookDeliveries.id)).limit(100);
  return (
    <>
      <PageHeader
        title={h.name}
        description={h.url}
        actions={
          <>
            <form action={pingWebhook}>
              <input type="hidden" name="id" value={h.id} />
              <Button variant="outline">Enviar prueba</Button>
            </form>
            <form action={toggleWebhook}>
              <input type="hidden" name="id" value={h.id} />
              <Button variant="outline">{h.enabled ? "Pausar" : "Activar"}</Button>
            </form>
            <DeleteForm title="Eliminar webhook" action={deleteWebhook}>
              <input type="hidden" name="id" value={h.id} />
              <Button variant="ghost" className="text-destructive">
                Borrar
              </Button>
            </DeleteForm>
          </>
        }
      />
      <Card className="mb-4">
        <CardContent className="grid gap-1 pt-4 text-xs text-muted-foreground">
          <p>
            Eventos: {h.events.join(", ")} · Cabeceras: <code>X-Matrix-Event</code>, <code>X-Matrix-Delivery</code>, <code>X-Matrix-Signature: sha256=HMAC(secreto, cuerpo)</code>
          </p>
          <p>Reintentos automáticos a 1 min, 5 min, 30 min y 2 h si tu servidor no responde 2xx.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Entregas recientes</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {deliveries.map((d) => (
            <details key={d.id} className="rounded-lg border border-border">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-2.5 text-[13px]">
                <Badge tone={d.ok ? "success" : d.nextAttemptAt ? "warning" : "danger"}>{d.statusCode ?? "—"}</Badge>
                <span className="font-mono text-xs">{d.event}</span>
                <span className="text-xs text-muted-foreground">
                  {timeAgo(d.createdAt)} · {d.attempts} intento(s){d.durationMs != null ? ` · ${d.durationMs} ms` : ""}
                </span>
                {!d.ok && (
                  <form action={redeliver} className="ml-auto">
                    <input type="hidden" name="id" value={d.id} />
                    <Button size="sm" variant="ghost">
                      Reenviar
                    </Button>
                  </form>
                )}
              </summary>
              <div className="grid gap-2 border-t border-border p-2.5">
                <pre className="max-h-60 overflow-auto rounded bg-black/40 p-2 font-mono text-[11px]">{JSON.stringify(d.payload, null, 2)}</pre>
                {d.response && <pre className="max-h-40 overflow-auto rounded bg-muted p-2 font-mono text-[11px] text-muted-foreground">{d.response}</pre>}
              </div>
            </details>
          ))}
          {!deliveries.length && <p className="text-xs text-muted-foreground">Aún no hay entregas.</p>}
        </CardContent>
      </Card>
    </>
  );
}
