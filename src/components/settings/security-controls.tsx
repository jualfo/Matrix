import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RegenerateCodes } from "@/components/settings/regenerate-codes";
import { MatrixPasswordPanel, MatrixSessionsPanel } from "@/components/settings/security-panels";
import type { SessionKind } from "@/components/arc/blocks/security-settings/security-settings";
import { formatDate, timeAgo } from "@/lib/utils";

type Account = { provider: "google" | "github"; email: string | null; createdAt: Date };
type Session = { id: string; userAgent: string | null; ip: string | null; lastSeenAt: Date; twoFactorVerifiedAt: Date | null };

export function deviceName(ua: string | null) {
  if (!ua) return "Dispositivo desconocido";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Otro";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "Navegador";
  return `${br} en ${os}`;
}

function deviceKind(ua: string | null): SessionKind {
  if (/iPad|Tablet/.test(ua ?? "")) return "tablet";
  if (/iPhone|Android.*Mobile/.test(ua ?? "")) return "phone";
  if (/Windows|Linux/.test(ua ?? "") && !/Android/.test(ua ?? "")) return "desktop";
  return "laptop";
}

/** Controles de las secciones Seguridad y Sesiones del centro de ajustes, por id de ajuste. */
export function securityControls({ backupCodes, accounts, sessions, currentSessionId, hasPassword, passwordChangedAt }: {
  backupCodes: number;
  hasPassword: boolean;
  passwordChangedAt: Date | null;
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
    password: (
      <MatrixPasswordPanel
        hasPassword={hasPassword}
        otherSessions={others}
        changedLabel={hasPassword ? (passwordChangedAt ? `Cambiada ${timeAgo(passwordChangedAt)}` : "Activa para entrar con tu correo") : "Sin contraseña: entras con Google o GitHub"}
      />
    ),
    "sessions-list": (
      <MatrixSessionsPanel
        sessions={sessions.map((s) => ({
          id: s.id,
          device: deviceName(s.userAgent),
          client: s.twoFactorVerifiedAt ? "2FA verificado" : "Sin verificar",
          place: s.ip ?? "IP desconocida",
          seen: s.id === currentSessionId ? "Activa ahora" : `Activa ${timeAgo(s.lastSeenAt)}`,
          kind: deviceKind(s.userAgent),
          current: s.id === currentSessionId,
          flag: s.twoFactorVerifiedAt ? undefined : "Sin 2FA",
        }))}
      />
    ),
  };
}
