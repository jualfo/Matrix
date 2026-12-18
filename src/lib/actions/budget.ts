"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { revalidatePath } from "next/cache";

const key = (month: string) => "finance.budget." + z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(month);
const t = schema.settings;
export async function readBudget(month: string) {
  const { user } = await authorize();
  const [row] = await db().select().from(t).where(and(eq(t.scope,"user"),eq(t.ownerId,user.id),eq(t.key,key(month))));
  return Number(row?.value ?? 0);
}
export async function saveBudget(month: string, amount: number) {
  const { user } = await authorize();
  const value = z.number().min(0).max(999999999999).parse(amount);
  await db().insert(t).values({ scope:"user", ownerId:user.id, key:key(month), value }).onDuplicateKeyUpdate({ set: { value } });
  revalidatePath("/finanzas");
}
