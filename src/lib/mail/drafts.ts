import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { open, seal } from "@/lib/vault";

export const draftInput = z.object({
  accountId: z.string().min(1).max(64),
  to: z.string().max(20000),
  cc: z.string().max(20000),
  subject: z.string().max(300),
  html: z.string().max(800000),
  attachments: z.array(z.string().max(1024)).max(40),
});
export type Draft = z.infer<typeof draftInput>;
export type Snapshot = { revision: string; draft: Draft };
const settings = schema.settings;

function location(userId: string, key: string) {
  const row = { scope: "user" as const, ownerId: userId, key: "mail.draft." + z.string().regex(/^[a-f0-9]{64}$/).parse(key) };
  const where = and(eq(settings.scope, row.scope), eq(settings.ownerId, userId), eq(settings.key, row.key));
  return { row, where };
}

export async function readDraft(userId: string, key: string): Promise<Snapshot | null> {
  const [saved] = await db().select().from(settings).where(location(userId, key).where);
  if (!saved) return null;
  const { revision, content } = saved.value as { revision: string; content: string };
  return { revision, draft: draftInput.parse(JSON.parse(open(content))) };
}

export async function writeDraft(userId: string, key: string, revision: string | null, draft: Draft | null) {
  const { row, where } = location(userId, key);
  return db().transaction(async tx => {
    const [saved] = await tx.select().from(settings).where(where).for("update");
    const current = saved ? (saved.value as { revision: string }).revision : null;
    if (current !== revision) return { conflict: true as const };
    if (!draft) {
      if (saved) await tx.delete(settings).where(where);
      return { revision: null };
    }
    const value = { revision: crypto.randomUUID(), content: seal(JSON.stringify(draft)) };
    if (saved) await tx.update(settings).set({ value }).where(where);
    else await tx.insert(settings).values({ ...row, value });
    return { revision: value.revision };
  });
}
