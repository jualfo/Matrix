import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DnsRecord } from "./godaddy";

// ─── Historial: copia de la zona antes de cada cambio ─────────────────
export type Backup = { at: string; by: string; action: string; records: DnsRecord[] };
const histKey = (domainId: string) => ({ scope: "workspace" as const, ownerId: "workspace", key: `dns_hist_${domainId}` });

export async function dnsHistory(domainId: string): Promise<Backup[]> {
  const k = histKey(domainId);
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, k.scope), eq(schema.settings.ownerId, k.ownerId), eq(schema.settings.key, k.key)))
    .limit(1);
  return (row?.value as Backup[] | undefined) ?? [];
}

export async function pushHistory(domainId: string, entry: Backup) {
  const value = [entry, ...(await dnsHistory(domainId))].slice(0, 20);
  await db().insert(schema.settings).values({ ...histKey(domainId), value }).onDuplicateKeyUpdate({ set: { value } });
}

