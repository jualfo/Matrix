import { DeleteForm } from "@/components/ui/confirm-delete";
import { asc, notLike } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can, PERMISSIONS, ROLE_LABELS } from "@/lib/auth/permissions";
import { changeRole, removeMember } from "@/lib/actions/team";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Avatar } from "@/components/shell/avatar";
import { allowedEmails } from "@/lib/env";
import { formatDate } from "@/lib/utils";
import type { Role } from "@/db/schema";

export const metadata = { title: "Equipo" };

const PERM_LABELS: Record<string, string> = {
  "projects.edit": "Editar proyectos",
  "tasks.edit": "Mover y crear tareas",
  "vault.use": "Vault",
  "infra.view": "Ver infraestructura",
  "infra.terminal": "Terminal SSH",
  "github.use": "GitHub",
  "billing.manage": "Facturación",
  "billing.ecf": "e-CF y DGII",
  "users.manage": "Gestionar equipo",
};

export default async function TeamPage() {
  const { user } = await requireUser();
  const users = await db().select().from(schema.users).where(notLike(schema.users.email, "removed+%")).orderBy(asc(schema.users.createdAt));
  const manage = can(user.role, "users.manage");
  const roles: Role[] = ["owner", "admin", "editor", "viewer"];
  return (
    <>
      <PageHeader title="Equipo" description="Quién tiene acceso a Matrix y qué puede hacer." />
      <div className="grid gap-4">
        <Card className="divide-y divide-border">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-3 p-3">
              <Avatar name={u.name} image={u.image} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">
                  {u.name} {u.id === user.id && <span className="text-xs wrap-anywhere text-muted-foreground">(tú)</span>}
                </p>
                <p className="text-xs wrap-anywhere text-muted-foreground">
                  {u.email} · desde {formatDate(u.createdAt)} {u.totpEnabled ? "· 2FA activo" : "· sin 2FA"}
                </p>
              </div>
              {manage && u.role !== "owner" && u.id !== user.id ? (
                <div className="flex items-center gap-2">
                  <form action={changeRole} className="flex gap-1">
                    <input type="hidden" name="id" value={u.id} />
                    <Select name="role" defaultValue={u.role} className="h-8 w-28">
                      {roles
                        .filter((r) => r !== "owner")
                        .map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                    </Select>
                    <Button size="sm" variant="secondary">
                      Cambiar
                    </Button>
                  </form>
                  <DeleteForm title="Quitar miembro" action={removeMember}>
                    <input type="hidden" name="id" value={u.id} />
                    <Button size="sm" variant="ghost" className="text-destructive">
                      Quitar acceso
                    </Button>
                  </DeleteForm>
                </div>
              ) : (
                <Badge>{ROLE_LABELS[u.role]}</Badge>
              )}
            </div>
          ))}
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Qué puede hacer cada rol</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11px] text-muted-foreground">
                  <th className="pb-2 font-normal">Permiso</th>
                  {roles.map((r) => (
                    <th key={r} className="pb-2 text-center font-normal">
                      {ROLE_LABELS[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(PERM_LABELS).map(([p, label]) => (
                  <tr key={p} className="border-t border-border">
                    <td className="py-1.5">{label}</td>
                    {roles.map((r) => (
                      <td key={r} className="py-1.5 text-center">
                        {(PERMISSIONS[p as keyof typeof PERMISSIONS] as readonly string[]).includes(r) ? "✓" : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="pt-3 text-xs wrap-anywhere text-muted-foreground">Correos autorizados por configuración: {allowedEmails().join(", ") || "ninguno"}.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
