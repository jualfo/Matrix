import Link from "next/link";
import { desc } from "drizzle-orm";
import { AlertTriangle, Bell } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { markAlertsRead } from "@/lib/actions/infra";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { timeAgo } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Alertas" };

export default async function AlertsPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const alerts = await db().select().from(schema.alerts).orderBy(desc(schema.alerts.id)).limit(200);
  const channels = ["Matrix", "correo", env().ALERT_WEBHOOK_URL ? "webhook" : null].filter(Boolean).join(", ");
  return (
    <>
      <PageHeader
        title="Alertas"
        description={`Llegan por: ${channels}.`}
        actions={
          alerts.some((a) => !a.readAt) && (
            <form action={markAlertsRead}>
              <Button variant="outline">Marcar todas como leídas</Button>
            </form>
          )
        }
      />
      {alerts.length === 0 ? (
        <EmptyState icon={Bell} title="Sin alertas" />
      ) : (
        <Card className="divide-y divide-border">
          {alerts.map((a) => (
            <div key={a.id} className={`flex items-start gap-3 p-3 ${a.readAt ? "opacity-60" : ""}`}>
              <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${a.severity === "critical" ? "text-destructive" : a.severity === "warning" ? "text-warning" : "text-sky-500"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{a.href ? <Link href={a.href} className="hover:underline">{a.title}</Link> : a.title}</p>
                {a.body && <p className="whitespace-pre-wrap text-xs text-muted-foreground">{a.body}</p>}
              </div>
              <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(a.createdAt)}</span>
              {!a.readAt && (
                <form action={markAlertsRead}>
                  <input type="hidden" name="id" value={a.id} />
                  <Button size="sm" variant="ghost">
                    Leída
                  </Button>
                </form>
              )}
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
