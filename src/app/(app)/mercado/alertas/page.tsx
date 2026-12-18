import { DeleteForm } from "@/components/ui/confirm-delete";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { deleteMarketAlert } from "@/lib/actions/market";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Alertas de precio" };

export default async function MarketAlertsPage() {
  const { user } = await requireUser();
  const rows = await db().select().from(schema.marketAlerts).where(eq(schema.marketAlerts.userId, user.id)).orderBy(desc(schema.marketAlerts.active), desc(schema.marketAlerts.createdAt));
  return (
    <>
      <PageHeader title="Alertas de precio" description="Se revisan cada 5 minutos. Al saltar llegan a tus alertas de Matrix (y Claude las ve). Créalas desde el terminal, en cada símbolo." />
      <Card className="divide-y divide-border">
        {rows.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 p-3 text-[13px]">
            <Badge tone={a.active ? "info" : "neutral"}>{a.active ? "Activa" : "Saltó"}</Badge>
            <span className="font-medium">{a.symbol}</span>
            <span>
              {a.op === "above" ? "sube de" : "baja de"} <b className="tabular-nums">{a.price}</b>
            </span>
            {a.note && <span className="text-xs text-muted-foreground">{a.note}</span>}
            {a.triggeredAt && <span className="text-xs text-muted-foreground">{a.triggeredAt.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "short", timeStyle: "short" })}</span>}
            <DeleteForm title="Eliminar alerta" action={deleteMarketAlert} className="ml-auto">
              <input type="hidden" name="id" value={a.id} />
              <Button size="sm" variant="ghost" className="text-muted-foreground">
                Borrar
              </Button>
            </DeleteForm>
          </div>
        ))}
        {!rows.length && <p className="p-8 text-center text-sm text-muted-foreground">Sin alertas.</p>}
      </Card>
    </>
  );
}
