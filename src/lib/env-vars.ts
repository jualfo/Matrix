import "server-only";
import { asc, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { open } from "@/lib/vault";
import type { EnvVariable } from "@/components/arc/blocks/env-variables/env-variables-data";

/** Lo que llega al navegador en lugar de un valor sensible (nunca se descifra para mostrarlo). */
export const SEALED = "__matrix_sellado__";

const fmt = (d: Date) => d.toLocaleDateString("es-DO", { day: "numeric", month: "short", timeZone: "America/Santo_Domingo" });

/** Variables de la biblioteca (projectId vacío) o de un proyecto, listas para el bloque de Arc. */
export async function envRows(projectId?: string): Promise<(EnvVariable & { projectIds: string[]; note: string | null })[]> {
  const [rows, users] = await Promise.all([
    db().select().from(schema.envVariables).orderBy(asc(schema.envVariables.key), desc(schema.envVariables.updatedAt)),
    db().select({ id: schema.users.id, name: schema.users.name }).from(schema.users),
  ]);
  return rows
    .filter((r) => !projectId || r.projectIds.includes(projectId))
    .map((r) => ({
      id: r.id,
      key: r.key,
      value: r.sensitive ? SEALED : open(r.value),
      environments: r.environments,
      sensitive: r.sensitive,
      updated: fmt(r.updatedAt),
      updatedBy: users.find((u) => u.id === r.updatedBy)?.name.split(" ")[0] ?? "—",
      projectIds: r.projectIds,
      note: r.note,
    }));
}
