import { DeleteForm } from "@/components/ui/confirm-delete";
import { db, schema } from "@/db";
import { todayLocal } from "@/lib/dates";
import { goalCurrent } from "@/lib/finance/data";
import { deleteGoal } from "@/lib/actions/finance";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GoalsBoard } from "@/components/finance/goals-board";
import { goalsView } from "@/lib/finance/goals-view";
import { requireUser } from "@/lib/auth";
import { Receipt } from "lucide-react";
import { GoalForm } from "@/components/finance/forms";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Metas" };

export default async function GoalsPage() {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Finanzas" />;
  const { user } = await requireUser();
  const today = todayLocal();
  const goals = await db().select().from(schema.goals);
  const vals = await Promise.all(goals.map(async (g) => ({ g, current: await goalCurrent(g.metric, today, g.current) })));
  const quarters = goalsView(vals, today, { name: user.name, avatar: user.image ?? undefined }, { name: "Facturación", icon: <Receipt className="size-3" /> });
  return (
    <>
      <PageHeader title="Metas" description="Las metas de ingresos se actualizan solas con tus cobros. Las tuyas se actualizan con «Anotar avance»." />
      <div className={`grid gap-4 lg:items-start ${vals.length ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : "max-w-3xl"}`}>
        {vals.length > 0 && <GoalsBoard quarters={quarters} />}
        <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Nueva meta</CardTitle>
          </CardHeader>
          <CardContent>
            <GoalForm />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Tus metas</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            {vals.map(({ g }) => (
              <div key={g.id} className="flex items-center gap-3 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{g.name}</span>
                <DeleteForm title="Eliminar meta" action={deleteGoal}>
                  <input type="hidden" name="id" value={g.id} />
                  <Button size="sm" variant="ghost" className="text-muted-foreground">
                    Quitar
                  </Button>
                </DeleteForm>
              </div>
            ))}
            {!vals.length && <p className="text-sm text-muted-foreground">Sin metas todavía.</p>}
          </CardContent>
        </Card>
        </div>
      </div>
    </>
  );
}
