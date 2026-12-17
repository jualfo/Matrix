import { AuthError } from "@/lib/auth";
import { z } from "zod";

export type ActionState = { error?: string; ok?: boolean; fieldErrors?: Record<string, string> } | undefined;

/** Convierte errores conocidos en mensajes para el formulario. */
export function toActionError(err: unknown): ActionState {
  if (err instanceof AuthError) return { error: err.message };
  if (err instanceof z.ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const i of err.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Revisa los campos marcados.", fieldErrors };
  }
  if (err && typeof err === "object" && "digest" in err) throw err; // redirect()/notFound()
  console.error(err);
  return { error: "Algo salió mal. Inténtalo de nuevo." };
}
