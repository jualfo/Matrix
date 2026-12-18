"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { cleanFolder, cleanName, removeStored } from "@/lib/files/storage";

export async function deleteFile(form: FormData) {
  const { user } = await authorize("projects.edit");
  const id = z.string().parse(form.get("id"));
  const [f] = await db().select().from(schema.files).where(eq(schema.files.id, id)).limit(1);
  if (!f) return;
  await removeStored(f.storageKey);
  await db().delete(schema.files).where(eq(schema.files.id, id));
  await recordActivity({ actorId: user.id, verb: "file.deleted", entityType: "file", projectId: f.projectId, summary: `Borró ${f.name}` });
  revalidatePath("/proyectos", "layout");
}

export async function renameFile(form: FormData) {
  await authorize("projects.edit");
  const input = z.object({ id: z.string(), name: z.string().min(1), folder: z.string().default("") }).parse(Object.fromEntries(form));
  await db()
    .update(schema.files)
    .set({ name: cleanName(input.name), folder: cleanFolder(input.folder) })
    .where(eq(schema.files.id, input.id));
  revalidatePath("/proyectos", "layout");
}
