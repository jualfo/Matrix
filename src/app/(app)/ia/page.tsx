import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { chatData, SUGGESTIONS } from "@/lib/ai/page-data";
import { IaShell } from "@/components/ai/ia-shell";
import { Chat } from "@/components/ai/chat";

export const metadata = { title: "IA 360" };

export default async function IaPage({ searchParams }: { searchParams: Promise<{ proyecto?: string }> }) {
  const { user } = await requireUser();
  const { proyecto } = await searchParams;
  const [data, project] = await Promise.all([
    chatData(user.id),
    proyecto ? db().select().from(schema.projects).where(eq(schema.projects.id, proyecto)).limit(1) : Promise.resolve([]),
  ]);
  const p = project[0];
  return (
    <IaShell userId={user.id}>
      <Chat
        key={proyecto ?? "nuevo"}
        initial={[]}
        providers={data.providers}
        prompts={data.prompts}
        projects={data.projects}
        defaults={{ provider: data.first, model: "", useContext: true }}
        projectId={p?.id}
        projectName={p?.name}
        suggestions={p ? [`¿Qué falta para terminar ${p.name}?`, `Propón un plan para las tareas abiertas de ${p.name}`, `Redacta una actualización de estado para el cliente de ${p.name}`] : SUGGESTIONS}
      />
    </IaShell>
  );
}
