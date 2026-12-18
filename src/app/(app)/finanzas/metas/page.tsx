import { DeleteForm } from "@/components/ui/confirm-delete";
import { db, schema } from "@/db";
import { todayLocal } from "@/lib/dates";
import { goalCurrent } from "@/lib/finance/data";
import { deleteGoal } from "@/lib/actions/finance";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GoalBar } from "@/components/finance/goal-bar";
import { GoalForm } from "@/components/finance/forms";

export const metadata = { title: "Metas" };

export default async function GoalsPage() {
  const today = todayLocal();
  const goals = await db().select().from(schema.goals);
  const vals = await Promise.all(goals.map(async (g) => ({ g, current: await goalCurrent(g.metric, today, g.current) })));
  return (
    <>
      <PageHeader title="Metas" description="Las metas de ingresos se actualizan solas con tus cobros." />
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
          <CardContent className="grid gap-5 pt-5">
            {vals.map(({ g, current }) => (
              <div key={g.id} className="flex items-start gap-3">
                <div className="flex-1">
                  <GoalBar name={g.name} current={current} target={g.target} dueDate={g.dueDate} />
                </div>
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
    </>
  );
}
