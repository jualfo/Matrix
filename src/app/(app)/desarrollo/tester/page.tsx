import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { createBin } from "@/lib/actions/dev";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Webhook tester" };

export default async function TesterPage() {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Desarrollo" />;
  await requireUser();
  const bins = await db()
    .select({ b: schema.hookBins, n: sql<number>`(SELECT COUNT(*) FROM hook_requests r WHERE r.bin_id = ${schema.hookBins.id})` })
    .from(schema.hookBins)
    .orderBy(desc(schema.hookBins.createdAt));
  return (
    <>
      <PageHeader title="Webhook tester" description="Crea una URL de prueba, apúntale cualquier servicio (Stripe, Meta, GitHub…) y mira exactamente qué envía." />
      <form action={createBin} className="mb-4 flex max-w-lg gap-2">
        <Input name="name" placeholder="Nombre (p. ej. Pruebas Meta)" />
        <Button>Crear receptor</Button>
      </form>
      <Card className="divide-y divide-border">
        {bins.map(({ b, n }) => (
          <Link key={b.id} href={`/desarrollo/tester/${b.id}`} className="flex items-center gap-3 p-3 text-[13px] hover:bg-accent/40">
            <span className="font-medium">{b.name}</span>
            <code className="truncate font-mono text-xs text-muted-foreground">/api/hooks/{b.token.slice(0, 8)}…</code>
            <span className="ml-auto text-xs text-muted-foreground">
              {Number(n)} peticiones · {timeAgo(b.createdAt)}
            </span>
          </Link>
        ))}
        {!bins.length && <p className="p-6 text-center text-sm text-muted-foreground">Sin receptores.</p>}
      </Card>
    </>
  );
}
