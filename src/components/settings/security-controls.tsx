import Link from "next/link";
import type { ReactNode } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RegenerateCodes } from "@/components/settings/regenerate-codes";
import { revokeSession } from "@/lib/actions/settings";
import { signOutOtherSessions } from "@/lib/actions/two-factor";
import { formatDate, timeAgo } from "@/lib/utils";

type Account = { provider: "google" | "github"; email: string | null; createdAt: Date };
type Session = { id: string; userAgent: string | null; ip: string | null; lastSeenAt: Date; twoFactorVerifiedAt: Date | null };

export function deviceName(ua: string | null) {
  if (!ua) return "Dispositivo desconocido";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Otro";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "Navegador";
  return `${br} en ${os}`;
}

/** Controles de las secciones Seguridad y Sesiones del centro de ajustes, por id de ajuste. */
export function securityControls({ backupCodes, accounts, sessions, currentSessionId }: {
  backupCodes: number;
  accounts: Account[];
  sessions: Session[];
  currentSessionId: string;
}): Record<string, ReactNode> {
  const linked = (provider: Account["provider"]) => {
    const acc = accounts.find((a) => a.provider === provider);
    const name = provider === "google" ? "Google" : "GitHub";
    return acc ? (
      <div className="flex flex-col items-end gap-1 text-right">
        <Badge tone="success">Vinculada</Badge>
        <span className="text-xs text-muted-foreground">{acc.email} · desde {formatDate(acc.createdAt)}</span>
      </div>
    ) : (
      <span className="max-w-56 text-right text-xs text-muted-foreground">Sin vincular · entra una vez con {name} usando tu mismo correo</span>
    );
  };
  const others = sessions.filter((s) => s.id !== currentSessionId).length;

  return {
    "two-factor": (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Badge tone="success">Activa</Badge>
        <Button asChild variant="outline" size="sm">
          <Link href="/2fa/configurar">Cambiar de app</Link>
        </Button>
      </div>
    ),
    "backup-codes": (
      <div className="grid gap-2">
        <p className="text-[13px]">
          <span className={backupCodes <= 2 ? "text-destructive" : ""}>{backupCodes} sin usar</span>
          <span className="text-muted-foreground"> · escribe tu código 2FA para generar otros diez.</span>
        </p>
        <RegenerateCodes />
      </div>
    ),
    "linked-google": linked("google"),
    "linked-github": linked("github"),
    "sessions-list": (
      <div className="grid gap-2">
        <ul className="divide-y divide-border rounded-lg border border-border">
          {sessions.map((s) => {
            const mobile = /iPhone|iPad|Android/.test(s.userAgent ?? "");
            const Icon = mobile ? Smartphone : Monitor;
            return (
              <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px]">{deviceName(s.userAgent)}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.ip ?? "IP desconocida"} · activa {timeAgo(s.lastSeenAt)} · {s.twoFactorVerifiedAt ? "2FA verificado" : "sin verificar"}
                  </p>
                </div>
                {s.id === currentSessionId ? (
                  <Badge tone="success">Esta sesión</Badge>
                ) : (
                  <form action={revokeSession}>
                    <input type="hidden" name="id" value={s.id} />
                    <Button variant="ghost" size="sm" className="text-destructive">Cerrar</Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
        {others > 0 && (
          <form action={signOutOtherSessions} className="flex justify-end">
            <Button variant="outline" size="sm">Cerrar las otras {others === 1 ? "sesión" : `${others} sesiones`}</Button>
          </form>
        )}
      </div>
    ),
  };
}
