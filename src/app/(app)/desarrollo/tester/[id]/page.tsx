import { DeleteForm } from "@/components/ui/confirm-delete";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { clearBin, deleteBin, updateBin } from "@/lib/actions/dev";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { AutoRefresh } from "@/components/dev/auto-refresh";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function BinPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Desarrollo" />;
  await requireUser();
  const id = (await params).id;
  const [b] = await db().select().from(schema.hookBins).where(eq(schema.hookBins.id, id)).limit(1);
  if (!b) notFound();
  const reqs = await db().select().from(schema.hookRequests).where(eq(schema.hookRequests.binId, id)).orderBy(desc(schema.hookRequests.id)).limit(100);
  const url = `${env().APP_URL}/api/hooks/${b.token}`;
  const pretty = (s: string | null) => {
    if (!s) return "";
    try {
      return JSON.stringify(JSON.parse(s), null, 2);
    } catch {
      return s;
    }
  };
  return (
    <>
      <PageHeader
        title={b.name}
        actions={
          <>
            <AutoRefresh seconds={5} />
            <form action={clearBin}>
              <input type="hidden" name="id" value={b.id} />
              <Button variant="outline">Vaciar</Button>
            </form>
            <DeleteForm title="Eliminar receptor" action={deleteBin}>
              <input type="hidden" name="id" value={b.id} />
              <Button variant="ghost" className="text-destructive">
                Borrar
              </Button>
            </DeleteForm>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-2">
          <code className="break-all rounded-lg border border-border bg-black/30 p-3 font-mono text-xs">{url}</code>
          {reqs.map((r) => (
            <details key={r.id} className="rounded-lg border border-border bg-card" open={r.id === reqs[0]?.id}>
              <summary className="flex cursor-pointer list-none items-center gap-3 p-2.5 text-[13px]">
                <Badge tone="info">{r.method}</Badge>
                <span className="font-mono text-xs">{r.query || "/"}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {timeAgo(r.createdAt)} · {r.ip}
                </span>
              </summary>
              <div className="grid gap-2 border-t border-border p-2.5 lg:grid-cols-2">
                <pre className="max-h-80 overflow-auto rounded bg-muted p-2 font-mono text-[11px]">{Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join("\n")}</pre>
                <pre className="max-h-80 overflow-auto rounded bg-black/40 p-2 font-mono text-[11px]">{pretty(r.body) || "(sin cuerpo)"}</pre>
              </div>
            </details>
          ))}
          {!reqs.length && <p className="py-10 text-center text-sm text-muted-foreground">Esperando peticiones…</p>}
        </div>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Respuesta</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={updateBin} className="grid gap-2">
              <input type="hidden" name="id" value={b.id} />
              <Input name="responseStatus" type="number" defaultValue={b.responseStatus} />
              <Textarea name="responseBody" defaultValue={b.responseBody ?? ""} rows={5} placeholder='{"ok":true}' className="font-mono text-xs" />
              <Button size="sm" variant="secondary">
                Guardar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
