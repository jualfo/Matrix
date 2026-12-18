"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { defaults, panelSchema, type Panel } from "@/lib/panel";
const t = schema.settings;
const key = "dashboard.v1";

export async function readPanel() {
  const { user } = await authorize();
  const [row] = await db().select().from(t).where(and(eq(t.scope, "user"), eq(t.ownerId, user.id), eq(t.key, key)));
  const prefs = panelSchema.safeParse(row?.value);
  return prefs.success ? prefs.data : defaults;
}

export async function savePanel(input: Panel) {
  const { user } = await authorize();
  const value = panelSchema.parse(input);
  await db().insert(t).values({ scope: "user", ownerId: user.id, key, value }).onDuplicateKeyUpdate({ set: { value } });
  revalidatePath("/", "layout");
}
