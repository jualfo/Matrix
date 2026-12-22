import { asc, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { envRows } from "@/lib/env-vars";
import { PageHeader } from "@/components/ui/page-header";
import { Forbidden } from "@/components/forbidden";
import { EnvBoard } from "@/components/env/env-board";
import { requirePermission } from "@/lib/auth";

export const metadata = { title: "Variables de entorno" };

export default async function EnvLibraryPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  const { user } = await requireUser();
  if (!can(user.role, "infra.manage")) return <Forbidden what="Variables de entorno" />;
  const [rows, projects] = await Promise.all([
    envRows(),
    db().select({ id: schema.projects.id, name: schema.projects.name, color: schema.projects.color }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
  ]);
  return (
    <>
      <PageHeader title="Variables de entorno" description="Una biblioteca común, cifrada. Los valores sensibles no se pueden volver a leer: solo reemplazar. Cada proyecto ve las que le des." />
      <EnvBoard rows={rows} projectName="Biblioteca" projects={projects} />
    </>
  );
}
