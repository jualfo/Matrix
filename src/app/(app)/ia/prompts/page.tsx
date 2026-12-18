import { DeleteForm } from "@/components/ui/confirm-delete";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { deletePrompt } from "@/lib/actions/ai";
import { IaShell } from "@/components/ai/ia-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PromptForm } from "@/components/ai/prompt-form";

export const metadata = { title: "Prompts" };

export default async function PromptsPage() {
  const { user } = await requireUser();
  const prompts = await db().select().from(schema.aiPrompts).where(eq(schema.aiPrompts.userId, user.id)).orderBy(asc(schema.aiPrompts.title));
  return (
    <IaShell userId={user.id}>
      <div className="mx-auto w-full max-w-3xl overflow-y-auto px-6 py-6">
        <PageHeader title="Prompts" description="Plantillas que insertas en el chat con un clic." />
        <div className="grid gap-4">
          <Card>
            <CardContent className="pt-5">
              <PromptForm />
            </CardContent>
          </Card>
          {prompts.map((p) => (
            <Card key={p.id}>
              <CardContent className="grid gap-2 pt-5">
                <PromptForm prompt={p} />
                <DeleteForm title="Eliminar prompt" action={deletePrompt} className="flex justify-end">
                  <input type="hidden" name="id" value={p.id} />
                  <Button size="sm" variant="ghost" className="text-destructive">
                    Borrar
                  </Button>
                </DeleteForm>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </IaShell>
  );
}
