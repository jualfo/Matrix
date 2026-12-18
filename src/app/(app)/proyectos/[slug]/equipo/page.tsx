import { DeleteForm } from "@/components/ui/confirm-delete";
import { and, eq, notLike } from "drizzle-orm";
import { db, schema } from "@/db";
import { getProjectBySlug } from "@/lib/queries";
import { addProjectMember, removeProjectMember } from "@/lib/actions/team";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Avatar } from "@/components/shell/avatar";

export default async function ProjectTeam({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const d = db();
  const [members, users] = await Promise.all([
    d
      .select({ m: schema.projectMembers, u: schema.users })
      .from(schema.projectMembers)
      .innerJoin(schema.users, eq(schema.projectMembers.userId, schema.users.id))
      .where(eq(schema.projectMembers.projectId, p.id)),
    d.select().from(schema.users).where(and(notLike(schema.users.email, "removed+%"))),
  ]);
  const free = users.filter((u) => !members.some((m) => m.u.id === u.id));
  return (
    <Card>
      <CardContent className="grid gap-3 pt-5">
        {members.map(({ m, u }) => (
          <div key={u.id} className="flex items-center gap-3">
            <Avatar name={u.name} image={u.image} />
            <div className="flex-1">
              <p className="text-[13px] font-medium">{u.name}</p>
              <p className="text-xs text-muted-foreground">{m.role}</p>
            </div>
            <DeleteForm title="Quitar miembro del proyecto" action={removeProjectMember}>
              <input type="hidden" name="projectId" value={p.id} />
              <input type="hidden" name="userId" value={u.id} />
              <Button size="sm" variant="ghost">
                Quitar
              </Button>
            </DeleteForm>
          </div>
        ))}
        {!members.length && <p className="text-xs text-muted-foreground">Nadie asignado todavía.</p>}
        {free.length > 0 && (
          <form action={addProjectMember} className="flex flex-wrap gap-2 border-t border-border pt-3">
            <input type="hidden" name="projectId" value={p.id} />
            <Select name="userId" className="w-56">
              {free.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
            <Input name="role" placeholder="Rol en el proyecto (Diseño, Backend…)" className="w-64" />
            <Button size="sm" variant="secondary">
              Añadir
            </Button>
          </form>
        )}
        <p className="text-[11px] text-muted-foreground">Para dar acceso a Matrix a alguien nuevo, invítalo en Equipo › Invitaciones.</p>
      </CardContent>
    </Card>
  );
}
