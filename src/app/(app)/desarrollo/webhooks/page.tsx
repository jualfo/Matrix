import Link from "next/link";
import { asc, ne } from "drizzle-orm";
import { Webhook } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { WebhookForm } from "@/components/dev/forms";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Webhooks" };

export default async function WebhooksPage() {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Desarrollo" />;
  await requireUser();
  const [hooks, projects] = await Promise.all([
    db().select().from(schema.webhooks).orderBy(asc(schema.webhooks.name)),
    db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
  ]);
  return (
    <>
      <PageHeader title="Webhooks" description="Matrix avisa a otras apps cuando pasa algo (tarea creada, factura cobrada, acceso…). Cada envío va firmado." />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Nuevo webhook</CardTitle>
          </CardHeader>
          <CardContent>
            <WebhookForm projects={projects} />
          </CardContent>
        </Card>
        {hooks.length === 0 ? (
          <EmptyState icon={Webhook} title="Sin webhooks" />
        ) : (
          <Card className="divide-y divide-border">
            {hooks.map((h) => (
              <Link key={h.id} href={`/desarrollo/webhooks/${h.id}`} className="flex flex-wrap items-center gap-3 p-3 text-[13px] hover:bg-accent/40">
                <span className={`size-2 rounded-full ${!h.enabled ? "bg-muted-foreground" : h.failures > 0 ? "bg-destructive" : "bg-success"}`} />
                <span className="font-medium">{h.name}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{h.url}</span>
                {h.events.map((e) => (
                  <Badge key={e}>{e}</Badge>
                ))}
                <span className="text-xs text-muted-foreground">{h.lastDeliveryAt ? timeAgo(h.lastDeliveryAt) : "Sin envíos"}</span>
              </Link>
            ))}
          </Card>
        )}
      </div>
    </>
  );
}
