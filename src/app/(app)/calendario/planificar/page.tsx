import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Planner } from "@/components/calendar/planner";

export const metadata = { title: "Planificar mi semana" };

export default async function PlanPage() {
  await requireUser();
  const projects = await db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.status, "active")).orderBy(asc(schema.projects.name));
  return (
    <>
      <PageHeader
        title="Planificar mi semana"
        description="Matrix reparte las horas estimadas de tus tareas abiertas en los huecos libres de tu calendario, primero lo que vence antes y lo más urgente. Revisa la propuesta y reserva los bloques en Google Calendar."
      />
      <Planner projects={projects} />
    </>
  );
}
