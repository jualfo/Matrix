"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { can } from "@/lib/auth/permissions";
import { authorize } from "@/lib/auth";
import { newId } from "@/lib/crypto";
import { toActionError, type ActionState } from "./result";

async function own(userId: string, id: string) {
  const [c] = await db()
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, userId)))
    .limit(1);
  return c;
}

export async function renameConversation(id: string, title: string) {
  const { user } = await authorize();
  if (!(await own(user.id, id))) return;
  await db().update(schema.aiConversations).set({ title: title.trim().slice(0, 200) || "Conversación" }).where(eq(schema.aiConversations.id, id));
  revalidatePath("/ia", "layout");
}

export async function togglePin(form: FormData) {
  const { user } = await authorize();
  const c = await own(user.id, z.string().parse(form.get("id")));
  if (!c) return;
  await db().update(schema.aiConversations).set({ pinned: !c.pinned }).where(eq(schema.aiConversations.id, c.id));
  revalidatePath("/ia", "layout");
}

export async function deleteConversation(form: FormData) {
  const { user } = await authorize();
  const c = await own(user.id, z.string().parse(form.get("id")));
  if (!c) return;
  await db().delete(schema.aiMessages).where(eq(schema.aiMessages.conversationId, c.id));
  await db().delete(schema.aiConversations).where(eq(schema.aiConversations.id, c.id));
  revalidatePath("/ia", "layout");
  redirect("/ia");
}

export async function savePrompt(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const input = z
      .object({ id: z.string().optional(), title: z.string().trim().min(1, "Ponle un título").max(120), body: z.string().trim().min(1, "Escribe el prompt").max(20000) })
      .parse(Object.fromEntries(form));
    if (input.id) {
      await db()
        .update(schema.aiPrompts)
        .set({ title: input.title, body: input.body })
        .where(and(eq(schema.aiPrompts.id, input.id), eq(schema.aiPrompts.userId, user.id)));
    } else await db().insert(schema.aiPrompts).values({ id: newId(), userId: user.id, title: input.title, body: input.body });
    revalidatePath("/ia", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deletePrompt(form: FormData) {
  const { user } = await authorize();
  await db()
    .delete(schema.aiPrompts)
    .where(and(eq(schema.aiPrompts.id, z.string().parse(form.get("id"))), eq(schema.aiPrompts.userId, user.id)));
  revalidatePath("/ia/prompts");
}

const convOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("unread"), value: z.boolean() }),
  z.object({ op: z.literal("pin"), value: z.boolean() }),
  z.object({ op: z.literal("rename"), title: z.string().trim().min(1).max(200) }),
  z.object({ op: z.literal("project"), projectId: z.string().nullable() }),
  z.object({ op: z.literal("section"), section: z.string().trim().max(60).nullable() }),
  z.object({ op: z.literal("archive"), value: z.boolean() }),
  z.object({ op: z.literal("delete") }),
]);

/** Menú «…» de cada conversación en la barra lateral de IA. */
export async function updateConversation(id: string, input: z.input<typeof convOp>): Promise<{ ok?: boolean; error?: string }> {
  const { user } = await authorize();
  const c = await own(user.id, z.string().parse(id));
  if (!c) return { error: "La conversación ya no existe." };
  const op = convOp.parse(input);
  const d = db();
  const set = (v: Partial<typeof schema.aiConversations.$inferInsert>) => d.update(schema.aiConversations).set(v).where(eq(schema.aiConversations.id, c.id));
  switch (op.op) {
    case "unread":
      await set({ unread: op.value, updatedAt: c.updatedAt });
      break;
    case "pin":
      await set({ pinned: op.value, updatedAt: c.updatedAt });
      break;
    case "rename":
      await set({ title: op.title, updatedAt: c.updatedAt });
      break;
    case "project": {
      if (op.projectId) {
        const [p] = await d.select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.id, op.projectId)).limit(1);
        if (!p) return { error: "Ese proyecto ya no existe." };
      }
      await set({ projectId: op.projectId, updatedAt: c.updatedAt });
      break;
    }
    case "section":
      await set({ section: op.section || null, updatedAt: c.updatedAt });
      break;
    case "archive":
      await set({ archivedAt: op.value ? new Date() : null, pinned: op.value ? false : c.pinned, updatedAt: c.updatedAt });
      break;
    case "delete":
      await d.delete(schema.aiMessages).where(eq(schema.aiMessages.conversationId, c.id));
      await d.delete(schema.aiConversations).where(eq(schema.aiConversations.id, c.id));
      break;
  }
  revalidatePath("/ia", "layout");
  return { ok: true };
}

/** Pregunta rápida desde el widget: respuesta corta con el estado de Matrix como contexto. No se guarda como conversación. */
export async function quickAsk(question: string, prefer: "claude" | "codex" | "gemini", history: { role: "user" | "assistant"; content: string }[]): Promise<{ ok: true; text: string; provider: string } | { ok: false; error: string }> {
  try {
    const { user } = await authorize();
    const q = String(question ?? "").trim().slice(0, 4000);
    if (!q) return { ok: false, error: "Escribe una pregunta." };
    const { askAi } = await import("@/lib/ai/oneshot");
    const { systemPrompt, transcript } = await import("@/lib/ai/context");
    const system = `${await systemPrompt({ useContext: true, billing: can(user.role, "billing.view") })}\n\nEstás en el widget de preguntas rápidas: responde en 1 a 4 frases, sin encabezados. Si hace falta un trabajo largo, sugiere abrirlo en IA 360.`;
    const hist = (Array.isArray(history) ? history : []).slice(-8).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 2000) }));
    const r = await askAi(transcript(hist, q), system, prefer);
    return { ok: true, text: r.text.trim(), provider: r.provider };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo preguntar." };
  }
}

/** Guarda la valoración (👍/👎) de una respuesta de la IA, con motivos y comentario. */
export async function rateAiMessage(input: { id: string; rating: "up" | "down" | null; reasons: string[]; comment: string }) {
  const { user } = await authorize();
  const v = z
    .object({ id: z.string().min(1).max(30), rating: z.enum(["up", "down"]).nullable(), reasons: z.array(z.string().max(60)).max(8), comment: z.string().max(500) })
    .parse(input);
  const [msg] = await db().select({ conv: schema.aiMessages.conversationId }).from(schema.aiMessages).where(eq(schema.aiMessages.id, v.id)).limit(1);
  if (!msg || !(await own(user.id, msg.conv))) throw new Error("No encontré esa respuesta.");
  const feedback = [v.reasons.join(", "), v.comment.trim()].filter(Boolean).join(" — ").slice(0, 600) || null;
  await db()
    .update(schema.aiMessages)
    .set({ rating: v.rating, feedback: v.rating ? feedback : null })
    .where(and(eq(schema.aiMessages.id, v.id), eq(schema.aiMessages.role, "assistant")));
}
