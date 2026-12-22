import { asc, isNull, max, notLike } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can, PERMISSIONS, ROLE_LABELS } from "@/lib/auth/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TeamPanel } from "@/components/team/team-panel";
import type { TeamInvite, TeamMember } from "@/components/arc/blocks/team-members/team-members";
import { allowedEmails } from "@/lib/env";
import { formatDate, timeAgo } from "@/lib/utils";
import type { Role } from "@/db/schema";
import { DataTable } from "@/components/ui/table";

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
  const manage = can(user.role, "users.manage");
  const d = db();
  const [users, seen, pending] = await Promise.all([
    d.select().from(schema.users).where(notLike(schema.users.email, "removed+%")).orderBy(asc(schema.users.createdAt)),
    d.select({ userId: schema.sessions.userId, at: max(schema.sessions.lastSeenAt) }).from(schema.sessions).groupBy(schema.sessions.userId),
    manage ? d.select().from(schema.invitations).where(isNull(schema.invitations.acceptedAt)).orderBy(asc(schema.invitations.createdAt)) : Promise.resolve([]),
  ]);
  const now = new Date().getTime();
  const lastSeen = new Map(seen.map((x) => [x.userId, x.at ? new Date(x.at) : null]));
  const members: TeamMember[] = users.map((u) => {
    const at = lastSeen.get(u.id) ?? null;
    const online = !!at && now - at.getTime() < 5 * 60_000;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      photo: u.image ?? undefined,
      role: u.role,
      you: u.id === user.id,
      online,
      active: `${online ? "Activo ahora" : at ? `Activo ${timeAgo(at)}` : `Desde ${formatDate(u.createdAt)}`}${u.totpEnabled ? "" : " · sin 2FA"}`,
    };
  });
  const invites: TeamInvite[] = pending.map((i) => ({ id: i.id, email: i.email, role: i.role, sent: `Invitada ${timeAgo(i.createdAt)}` }));
  const roles: Role[] = ["owner", "admin", "editor", "viewer"];
  return (
    <>
      <div className="mx-auto grid w-full max-w-5xl gap-4">
        <TeamPanel members={members} invites={invites} canManage={manage} />
        <Card>
          <CardHeader>
            <CardTitle>Qué puede hacer cada rol</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <DataTable>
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
            </DataTable>
            <p className="pt-3 text-xs wrap-anywhere text-muted-foreground">Correos autorizados por configuración: {allowedEmails().join(", ") || "ninguno"}.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
