import { DeleteForm } from "@/components/ui/confirm-delete";
import { getProjectBySlug } from "@/lib/queries";
import { clientList } from "@/lib/billing/queries";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { deleteProject } from "@/lib/actions/projects";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ProjectForm } from "@/components/projects/project-form";
import { FtpForm } from "@/components/projects/ftp-form";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";

export default async function ProjectSettings({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  const p = await getProjectBySlug((await params).slug);
  const clients = (await clientList()).map((c) => ({ id: c.id, name: c.name }));
  const servers = can(user.role, "infra.manage") ? await db().select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host }).from(schema.servers).orderBy(asc(schema.servers.name)) : [];
  return (
    <div className="grid max-w-3xl gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Datos del proyecto</CardTitle>
        </CardHeader>
        <CardContent>
          <ProjectForm project={p} clients={clients} servers={servers} />
        </CardContent>
      </Card>
      {can(user.role, "infra.manage") && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Acceso por FTP</CardTitle>
              <CardDescription>Para webs que no están en tus servidores de Infra (un hosting compartido, por ejemplo): ver y editar sus archivos desde Archivos.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <FtpForm projectId={p.id} onServer={!!(p.serverId && p.serverPath)} current={{ protocol: p.ftpProtocol, host: p.ftpHost, port: p.ftpPort, user: p.ftpUser, path: p.ftpPath, hasSecret: !!p.ftpSecret }} />
          </CardContent>
        </Card>
      )}
      {can(user.role, "projects.delete") && (
        <Card className="border-destructive/40">
          <CardHeader>
            <div>
              <CardTitle className="text-destructive">Eliminar proyecto</CardTitle>
              <CardDescription>
                Borra el proyecto con todas sus tareas e hitos. No se puede deshacer; si solo quieres ocultarlo, cambia el estado a Archivado.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <DeleteForm title="Eliminar proyecto para siempre" action={deleteProject} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={p.id} />
              <Input name="confirm" placeholder={`Escribe ${p.slug} para confirmar`} className="max-w-xs" required pattern={p.slug.replace(/[-]/g, "\\-")} />
              <Button variant="destructive">Eliminar para siempre</Button>
            </DeleteForm>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
