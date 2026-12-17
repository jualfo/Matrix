import { desc, eq } from "drizzle-orm";
import { Monitor } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { revokeSession } from "@/lib/actions/settings";
import { signOutOtherSessions } from "@/lib/actions/two-factor";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Sesiones" };

function device(ua: string | null) {
  if (!ua) return "Dispositivo desconocido";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Otro";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "Navegador";
  return `${br} en ${os}`;
}

export default async function SessionsPage() {
  const { user, session } = await requireUser();
  const sessions = await db().select().from(schema.sessions).where(eq(schema.sessions.userId, user.id)).orderBy(desc(schema.sessions.lastSeenAt));
  return (
    <>
      <PageHeader
        title="Sesiones"
        description="Dispositivos con la sesión abierta."
        actions={
          sessions.length > 1 && (
            <form action={signOutOtherSessions}>
              <Button variant="outline" size="sm">
                Cerrar todas las demás
              </Button>
            </form>
          )
        }
      />
      <Card className="divide-y divide-border">
        {sessions.map((s) => (
          <div key={s.id} className="flex items-center gap-3 p-3">
            <Monitor className="size-4 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px]">{device(s.userAgent)}</p>
              <p className="text-xs text-muted-foreground">
                {s.ip ?? "IP desconocida"} · activa {timeAgo(s.lastSeenAt)} · {s.twoFactorVerifiedAt ? "2FA verificado" : "sin verificar"}
              </p>
            </div>
            {s.id === session.id ? (
              <Badge tone="success">Esta sesión</Badge>
            ) : (
              <form action={revokeSession}>
                <input type="hidden" name="id" value={s.id} />
                <Button variant="ghost" size="sm" className="text-destructive">
                  Cerrar
                </Button>
              </form>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
