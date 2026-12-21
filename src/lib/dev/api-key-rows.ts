import type { ApiKeyRow } from "@/components/arc/blocks/api-keys/api-keys";
import { formatDate, timeAgo } from "@/lib/utils";

/** Días sin uso a partir de los que una llave se marca como olvidada. */
export const IDLE_DAYS = 30;

type KeyRecord = { id: string; name: string; prefix: string; scope: "read" | "write"; projectId: string | null; lastUsedAt: Date | null; expiresAt: Date | null; createdAt: Date };

/** Convierte una fila de `api_keys` en lo que pinta el bloque de Arc. */
export function toApiKeyRow(k: KeyRecord, owner: { name: string; image?: string | null }, projects: { id: string; name: string }[], now = new Date()): ApiKeyRow {
  const idleDays = k.lastUsedAt ? Math.floor((now.getTime() - k.lastUsedAt.getTime()) / 86400000) : null;
  const expired = !!k.expiresAt && k.expiresAt <= now;
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    scope: k.scope,
    project: k.projectId ? (projects.find((p) => p.id === k.projectId)?.name ?? "Un proyecto") : undefined,
    created: formatDate(k.createdAt),
    used: k.lastUsedAt ? timeAgo(k.lastUsedAt, now) : "never",
    expires: k.expiresAt ? (expired ? "Caducada" : `Caduca ${formatDate(k.expiresAt)}`) : undefined,
    idle: expired
      ? "Esta llave ya caducó: sus peticiones fallan. Revócala para quitarla de la lista."
      : idleDays !== null && idleDays >= IDLE_DAYS
        ? `Sin peticiones en ${idleDays} días. Revócala si nada depende de ella.`
        : undefined,
    owner: { name: owner.name, photo: owner.image ?? undefined },
  };
}
