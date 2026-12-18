import "server-only";
import { db, schema } from "@/db";
import { requestMeta } from "@/lib/auth/session";

export type ActivityInput = {
  actorId: string | null;
  verb: string;
  entityType: string;
  entityId?: string | null;
  projectId?: string | null;
  summary: string;
  meta?: Record<string, unknown>;
};

/**
 * Registra un evento en el registro de actividad (inmutable).
 * Nunca debe romper la acción que lo llama: los errores solo se anotan en consola.
 */
export async function recordActivity(input: ActivityInput) {
  try {
    const { ip } = await requestMeta().catch(() => ({ ip: null }));
    await db()
      .insert(schema.activityLog)
      .values({
        actorId: input.actorId,
        verb: input.verb,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        projectId: input.projectId ?? null,
        summary: input.summary.slice(0, 300),
        meta: input.meta ?? null,
        ip,
      });
  } catch (err) {
    console.error("[activity] no se pudo registrar", input.verb, err);
  }
  // Webhooks salientes (no bloquea ni rompe la acción).
  try {
    const { emitWebhookEvent } = await import("@/lib/dev/webhooks");
    await emitWebhookEvent(input);
  } catch (err) {
    console.error("[webhooks]", err);
  }
}

export const ENTITY_LABELS: Record<string, string> = {
  auth: "Acceso",
  project: "Proyectos",
  task: "Tareas",
  vault: "Vault",
  settings: "Ajustes",
  security: "Seguridad",
};
