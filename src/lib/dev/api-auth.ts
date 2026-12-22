import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { db, schema } from "@/db";
import { sha256Hex } from "@/lib/crypto";
import { can } from "@/lib/auth/permissions";

/** Genera una llave nueva. Solo se muestra una vez; se guarda su hash. */
export function newApiKey() {
  const raw = `mx_${randomBytes(24).toString("base64url")}`;
  return { raw, prefix: raw.slice(0, 10), hash: sha256Hex(raw) };
}

export type ApiCaller = { keyId: string; userId: string; scope: "read" | "write"; projectId: string | null };

/** Valida «Authorization: Bearer mx_…» (o ?key= para integraciones simples). */
export async function apiCaller(req: Request): Promise<ApiCaller | NextResponse> {
  const auth = req.headers.get("authorization") ?? "";
  const url = new URL(req.url);
  const raw = auth.startsWith("Bearer ") ? auth.slice(7).trim() : (url.searchParams.get("key") ?? "");
  const c = await callerFromKey(raw);
  return c ?? NextResponse.json({ error: "Falta la API key o no es válida (Authorization: Bearer mx_…)" }, { status: 401 });
}

/** Resuelve una llave mx_ sin depender de la petición (la usa también el MCP). */
export async function callerFromKey(raw: string): Promise<ApiCaller | null> {
  if (!raw.startsWith("mx_")) return null;
  const [key] = await db()
    .select()
    .from(schema.apiKeys)
    .where(and(eq(schema.apiKeys.keyHash, sha256Hex(raw)), isNull(schema.apiKeys.revokedAt)))
    .limit(1);
  if (!key || (key.expiresAt && key.expiresAt < new Date())) return null;
  // La llave vale lo que vale su dueño hoy: si ya no es Owner o Admin (o lo quitaron), deja de funcionar.
  const [owner] = await db().select({ role: schema.users.role, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, key.userId)).limit(1);
  if (!owner || !can(owner.role, "settings.workspace") || owner.email.endsWith("@matrix.invalid")) return null;
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 60_000)
    await db().update(schema.apiKeys).set({ lastUsedAt: new Date() }).where(eq(schema.apiKeys.id, key.id));
  return { keyId: key.id, userId: key.userId, scope: key.scope, projectId: key.projectId };
}

export function needsWrite(c: ApiCaller) {
  return c.scope !== "write" ? NextResponse.json({ error: "Esta API key es de solo lectura" }, { status: 403 }) : null;
}
