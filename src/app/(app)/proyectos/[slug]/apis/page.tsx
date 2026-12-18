import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { ExternalLink, KeyRound } from "lucide-react";
import { db, schema } from "@/db";
import { getProjectBySlug } from "@/lib/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/utils";

export default async function ProjectApis({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const d = db();
  const [libs, keys, hooks, vault] = await Promise.all([
    d.select().from(schema.apiLibrary).where(eq(schema.apiLibrary.projectId, p.id)),
    d.select().from(schema.apiKeys).where(and(eq(schema.apiKeys.projectId, p.id), isNull(schema.apiKeys.revokedAt))).orderBy(desc(schema.apiKeys.createdAt)),
    d.select().from(schema.webhooks).where(eq(schema.webhooks.projectId, p.id)),
    d.select({ id: schema.vaultItems.id, name: schema.vaultItems.name, kind: schema.vaultItems.kind }).from(schema.vaultItems).where(eq(schema.vaultItems.projectId, p.id)),
  ]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>APIs que usa el proyecto</CardTitle>
          <Button asChild size="sm" variant="outline">
            <Link href="/desarrollo/librerias">Librería</Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-2">
          {libs.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-3 text-[13px]">
              <span className="font-medium">{l.name}</span>
              {l.category && <Badge>{l.category}</Badge>}
              {l.baseUrl && <code className="truncate font-mono text-xs text-muted-foreground">{l.baseUrl}</code>}
              {l.docsUrl && (
                <a href={l.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs hover:underline">
                  <ExternalLink className="size-3" /> Docs
                </a>
              )}
            </div>
          ))}
          {!libs.length && <p className="text-xs text-muted-foreground">Asigna APIs a este proyecto desde la librería.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Credenciales en el Vault</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1.5">
          {vault.map((v) => (
            <Link key={v.id} href="/vault" className="flex items-center gap-2 text-[13px] hover:underline">
              <KeyRound className="size-3.5 text-muted-foreground" /> {v.name} <Badge>{v.kind}</Badge>
            </Link>
          ))}
          {!vault.length && <p className="text-xs text-muted-foreground">Sin credenciales vinculadas.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Llaves y webhooks de Matrix</CardTitle>
          <Button asChild size="sm" variant="outline">
            <Link href="/desarrollo">Gestionar</Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-1.5 text-[13px]">
          {keys.map((k) => (
            <div key={k.id} className="flex items-center gap-2">
              <code className="font-mono text-xs">{k.prefix}…</code> {k.name}
              <span className="ml-auto text-xs text-muted-foreground">{k.lastUsedAt ? timeAgo(k.lastUsedAt) : "sin usar"}</span>
            </div>
          ))}
          {hooks.map((h) => (
            <Link key={h.id} href={`/desarrollo/webhooks/${h.id}`} className="flex items-center gap-2 hover:underline">
              <span className={`size-2 rounded-full ${h.enabled ? "bg-success" : "bg-muted-foreground"}`} /> {h.name}
            </Link>
          ))}
          {!keys.length && !hooks.length && <p className="text-xs text-muted-foreground">Ninguna limitada a este proyecto.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
