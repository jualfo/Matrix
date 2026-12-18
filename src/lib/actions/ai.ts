"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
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
