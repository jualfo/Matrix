import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { open, seal } from "@/lib/vault";

/** Tipos de registro que Matrix deja editar (NS y SOA los gestiona el proveedor). */
export const DNS_TYPES = ["A", "AAAA", "CNAME", "MX", "TXT", "SRV", "CAA"] as const;
export type DnsType = (typeof DNS_TYPES)[number];

export type DnsRecord = {
  type: string;
  name: string;
  data: string;
  ttl: number;
  priority?: number;
  weight?: number;
  port?: number;
  service?: string;
  protocol?: string;
};

type Creds = { key: string; secret: string | null; shopperId?: string | null; verifiedAt?: string };
const KEY = { scope: "workspace" as const, ownerId: "workspace", key: "dns_godaddy" };
const API = "https://api.godaddy.com/v1";

export class DnsError extends Error {}

async function readCreds(): Promise<Creds | null> {
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, KEY.scope), eq(schema.settings.ownerId, KEY.ownerId), eq(schema.settings.key, KEY.key)))
    .limit(1);
  const v = row?.value as { key?: string; secret?: string; shopperId?: string | null; verifiedAt?: string } | undefined;
  if (!v?.key) return null;
  return { key: open(v.key), secret: v.secret ? open(v.secret) : null, shopperId: v.shopperId, verifiedAt: v.verifiedAt };
}

export async function godaddyStatus() {
  const c = await readCreds().catch(() => null);
  return c ? { connected: true as const, keyHint: `${c.secret ? "llave clásica" : "token"} ${c.key.slice(0, 4)}…`, verifiedAt: c.verifiedAt ?? null } : { connected: false as const };
}

async function call<T>(creds: Pick<Creds, "key" | "secret">, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    // Token personal (PAT): Bearer. Llave clásica: sso-key KEY:SECRET.
    headers: { Authorization: creds.secret ? `sso-key ${creds.key}:${creds.secret}` : `Bearer ${creds.key}`, Accept: "application/json", "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string; message?: string; fields?: { message?: string }[] } | null;
    const detail = body?.fields?.map((f) => f.message).filter(Boolean).join("; ") || body?.message || res.statusText;
    if (res.status === 401) throw new DnsError("GoDaddy rechazó el token (401): está mal copiado, caducó o es de OTE en lugar de Producción.");
    if (res.status === 403) throw new DnsError(`GoDaddy no deja hacer esto con este token (403). Revisa que tenga los permisos domains.domain:read y domains.dns:update. ${detail}`);
    if (res.status === 404) throw new DnsError("GoDaddy no encuentra ese dominio en tu cuenta.");
    if (res.status === 429) throw new DnsError("GoDaddy limita las peticiones; espera un minuto.");
    throw new DnsError(`GoDaddy ${res.status}: ${detail}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

async function creds() {
  const c = await readCreds();
  if (!c) throw new DnsError("Conecta tu cuenta de GoDaddy en Infraestructura › Dominios › Proveedor DNS.");
  return c;
}

export type GdDomain = { domain: string; status: string; expires?: string; nameServers?: string[] | null; renewAuto?: boolean };

/** Verifica la llave y la guarda cifrada. */
export async function saveGodaddyCreds(key: string, secret: string | null) {
  const list = await call<GdDomain[]>({ key, secret }, "/domains?statuses=ACTIVE&limit=500");
  const value = { key: seal(key), secret: secret ? seal(secret) : null, verifiedAt: new Date().toISOString(), shopperId: null };
  await db().insert(schema.settings).values({ ...KEY, value }).onDuplicateKeyUpdate({ set: { value } });
  return list;
}

export async function removeGodaddyCreds() {
  await db()
    .delete(schema.settings)
    .where(and(eq(schema.settings.scope, KEY.scope), eq(schema.settings.ownerId, KEY.ownerId), eq(schema.settings.key, KEY.key)));
}

export async function listGodaddyDomains() {
  return call<GdDomain[]>(await creds(), "/domains?statuses=ACTIVE&limit=500");
}

export async function getGodaddyDomain(domain: string) {
  return call<GdDomain>(await creds(), `/domains/${encodeURIComponent(domain)}`);
}

export async function listRecords(domain: string): Promise<DnsRecord[]> {
  const rows = await call<DnsRecord[]>(await creds(), `/domains/${encodeURIComponent(domain)}/records`);
  return rows.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name) || a.data.localeCompare(b.data));
}

/** Sustituye todos los registros de un tipo y nombre (así funciona la API de GoDaddy). */
export async function replaceSet(domain: string, type: DnsType, name: string, records: Omit<DnsRecord, "type" | "name">[]) {
  const c = await creds();
  const path = `/domains/${encodeURIComponent(domain)}/records/${type}/${encodeURIComponent(name)}`;
  if (!records.length) return call<void>(c, path, { method: "DELETE" });
  return call<void>(c, path, { method: "PUT", body: JSON.stringify(records) });
}

/** Clave estable de un registro para editarlo o borrarlo. */
export const recordKey = (r: Pick<DnsRecord, "type" | "name" | "data">) => `${r.type}|${r.name}|${r.data}`;

/** Campos que GoDaddy acepta según el tipo. */
export function cleanRecord(r: DnsRecord): Omit<DnsRecord, "type" | "name"> {
  const base: Omit<DnsRecord, "type" | "name"> = { data: r.data, ttl: Math.max(600, r.ttl || 3600) };
  if (r.type === "MX") base.priority = r.priority ?? 10;
  if (r.type === "SRV") Object.assign(base, { priority: r.priority ?? 0, weight: r.weight ?? 0, port: r.port ?? 0, service: r.service, protocol: r.protocol });
  return base;
}
