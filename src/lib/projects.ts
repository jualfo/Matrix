import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { projectKey, slugify } from "@/lib/utils";

/** Slug y clave únicos para un proyecto nuevo (p. ej. «web-cedimat» y «WC»). */
export async function uniqueSlugAndKey(name: string) {
  const d = db();
  const base = slugify(name) || "proyecto";
  let slug = base;
  for (let i = 2; (await d.select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.slug, slug)).limit(1)).length; i++)
    slug = `${base}-${i}`;
  const baseKey = projectKey(name);
  let key = baseKey;
  for (let i = 2; (await d.select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.key, key)).limit(1)).length; i++)
    key = `${baseKey.slice(0, 5)}${i}`;
  return { slug, key };
}
