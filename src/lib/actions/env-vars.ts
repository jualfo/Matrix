"use server";
import { revalidatePath } from "next/cache";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { seal } from "@/lib/vault";
import { SEALED } from "@/lib/env-vars";

const row = z.object({
  id: z.string().min(1).max(26),
  key: z.string().trim().min(1).max(120).regex(/^[A-Za-z_][A-Za-z0-9_]*$/),
  value: z.string().max(20_000),
  environments: z.array(z.enum(["development", "preview", "production"])).min(1),
  sensitive: z.boolean(),
});

/**
 * Guarda el estado del bloque: crea, cambia y quita variables. En la biblioteca, quitar borra;
 * dentro de un proyecto, quitar solo le retira el acceso (la variable sigue en la biblioteca).
 */
export async function syncEnvVariables(projectId: string | null, input: unknown[]): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user } = await authorize("infra.manage");
    const rows = z.array(row).max(500).parse(input);
    const d = db();
    const existing = await d.select().from(schema.envVariables);
    const inScope = existing.filter((e) => !projectId || e.projectIds.includes(projectId));
    const incoming = new Set(rows.map((r) => r.id));
    let created = 0,
      changed = 0,
      removed = 0;
    for (const r of rows) {
      const prev = existing.find((e) => e.id === r.id);
      const keepValue = r.value === SEALED && prev;
      if (!prev) {
        if (r.value === SEALED) continue;
        await d.insert(schema.envVariables).values({ id: r.id, key: r.key, value: seal(r.value), environments: r.environments, sensitive: r.sensitive, projectIds: projectId ? [projectId] : [], updatedBy: user.id });
        created++;
        continue;
      }
      const sameEnvs = prev.environments.join() === r.environments.join();
      if (keepValue && sameEnvs && prev.sensitive === r.sensitive && prev.key === r.key) continue;
      await d
        .update(schema.envVariables)
        .set({ key: r.key, environments: r.environments, sensitive: prev.sensitive || r.sensitive, ...(keepValue ? {} : { value: seal(r.value) }), updatedBy: user.id })
        .where(eq(schema.envVariables.id, prev.id));
      changed++;
    }
    for (const gone of inScope.filter((e) => !incoming.has(e.id))) {
      if (projectId) await d.update(schema.envVariables).set({ projectIds: gone.projectIds.filter((p) => p !== projectId) }).where(eq(schema.envVariables.id, gone.id));
      else await d.delete(schema.envVariables).where(eq(schema.envVariables.id, gone.id));
      removed++;
    }
    await recordActivity({
      actorId: user.id,
      verb: "env.saved",
      entityType: "env",
      projectId: projectId ?? undefined,
      summary: `Variables de entorno${projectId ? " del proyecto" : ""}: ${created} nuevas, ${changed} cambiadas, ${removed} ${projectId ? "retiradas" : "borradas"}`,
    });
    revalidatePath("/infra/variables");
    revalidatePath("/proyectos", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? "Hay una variable con un nombre o valor no válido." : e instanceof Error ? e.message : "No se pudo guardar." };
  }
}

/** Da o quita a un proyecto el acceso a variables de la biblioteca. */
export async function setEnvAccess(projectId: string, ids: string[], grant: boolean) {
  const { user } = await authorize("infra.manage");
  const pid = z.string().max(26).parse(projectId);
  const list = z.array(z.string().max(26)).max(500).parse(ids);
  if (!list.length) return;
  const rows = await db().select().from(schema.envVariables).where(inArray(schema.envVariables.id, list));
  for (const r of rows) {
    const next = grant ? [...new Set([...r.projectIds, pid])] : r.projectIds.filter((p) => p !== pid);
    await db().update(schema.envVariables).set({ projectIds: next }).where(eq(schema.envVariables.id, r.id));
  }
  const [p] = await db().select({ name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.id, pid)).limit(1);
  await recordActivity({ actorId: user.id, verb: "env.access", entityType: "env", projectId: pid, summary: `${grant ? "Dio" : "Quitó"} acceso a ${rows.map((r) => r.key).join(", ")} ${grant ? "a" : "de"} ${p?.name ?? "un proyecto"}` });
  revalidatePath("/infra/variables");
  revalidatePath("/proyectos", "layout");
}
