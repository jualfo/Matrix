import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { open, seal } from "@/lib/vault";

const KEY = { scope: "workspace" as const, ownerId: "workspace", key: "home_assistant" };
export class HaError extends Error {}

export type HaState = { entity_id: string; state: string; attributes: Record<string, unknown>; last_changed: string; last_updated: string };
export type HaArea = { id: string; name: string; entities: string[] };

type Conn = { url: string; token: string };

async function conn(): Promise<Conn | null> {
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, KEY.scope), eq(schema.settings.ownerId, KEY.ownerId), eq(schema.settings.key, KEY.key)))
    .limit(1);
  const v = row?.value as { url?: string; token?: string } | undefined;
  return v?.url && v.token ? { url: v.url, token: open(v.token) } : null;
}

export async function haStatus() {
  const c = await conn().catch(() => null);
  return c ? { connected: true as const, url: c.url } : { connected: false as const, url: null };
}

async function req<T>(c: Conn, path: string, init?: RequestInit & { raw?: boolean }): Promise<T> {
  const ctrl = AbortSignal.timeout(15_000);
  const res = await fetch(`${c.url}${path}`, {
    ...init,
    signal: ctrl,
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  }).catch((e: Error) => {
    throw new HaError(`No se pudo contactar con Home Assistant en ${c.url}: ${e.message}`);
  });
  if (res.status === 401) throw new HaError("Home Assistant rechazó el token (401). Crea otro token de larga duración.");
  if (!res.ok) throw new HaError(`Home Assistant ${res.status}: ${(await res.text()).slice(0, 200)}`);
  if (init?.raw) return res as unknown as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function need() {
  const c = await conn();
  if (!c) throw new HaError("Conecta Home Assistant en Casa › Conexión.");
  return c;
}

export function normalizeUrl(v: string) {
  const u = new URL(v.trim().startsWith("http") ? v.trim() : `https://${v.trim()}`);
  return `${u.protocol}//${u.host}`;
}

/** Verifica y guarda la conexión (token cifrado). */
export async function saveHa(url: string, token: string) {
  const c = { url: normalizeUrl(url), token: token.trim() };
  const cfg = await req<{ location_name: string; version: string }>(c, "/api/config");
  const value = { url: c.url, token: seal(c.token) };
  await db().insert(schema.settings).values({ ...KEY, value }).onDuplicateKeyUpdate({ set: { value } });
  return cfg;
}

export async function removeHa() {
  await db()
    .delete(schema.settings)
    .where(and(eq(schema.settings.scope, KEY.scope), eq(schema.settings.ownerId, KEY.ownerId), eq(schema.settings.key, KEY.key)));
}

export async function haConfig() {
  return req<{ location_name: string; version: string; time_zone: string; unit_system: Record<string, string> }>(await need(), "/api/config");
}

export async function haStates() {
  return req<HaState[]>(await need(), "/api/states");
}

export async function haState(entityId: string) {
  return req<HaState>(await need(), `/api/states/${encodeURIComponent(entityId)}`);
}

/** Áreas con sus entidades, vía la API de plantillas (no hay endpoint REST de áreas). */
export async function haAreas(): Promise<HaArea[]> {
  const tpl = "{% set ns = namespace(o=[]) %}{% for a in areas() %}{% set ns.o = ns.o + [{'id': a, 'name': area_name(a), 'entities': area_entities(a) + (area_devices(a) | map('device_entities') | sum(start=[]))}] %}{% endfor %}{{ ns.o | to_json }}";
  const c = await need();
  const res = await req<Response>(c, "/api/template", { method: "POST", body: JSON.stringify({ template: tpl }), raw: true });
  try {
    const list = JSON.parse(await res.text()) as HaArea[];
    return list.map((a) => ({ ...a, entities: [...new Set(a.entities)] }));
  } catch {
    return [];
  }
}

export async function haServices() {
  return req<{ domain: string; services: Record<string, { name?: string; description?: string }> }[]>(await need(), "/api/services");
}

export async function callService(domain: string, service: string, data: Record<string, unknown> = {}) {
  if (!/^[a-z0-9_]+$/.test(domain) || !/^[a-z0-9_]+$/.test(service)) throw new HaError("Servicio no válido");
  return req<HaState[]>(await need(), `/api/services/${domain}/${service}`, { method: "POST", body: JSON.stringify(data) });
}

/** Imagen de una cámara a través de Matrix (el token nunca llega al navegador). */
export async function cameraSnapshot(entityId: string) {
  if (!/^camera\.[a-z0-9_]+$/.test(entityId)) throw new HaError("Cámara no válida");
  return req<Response>(await need(), `/api/camera_proxy/${entityId}`, { raw: true });
}

/** Servicios de notificación de Alexa Media Player (notify.alexa_media_*). */
export async function alexaTargets() {
  const all = await haServices();
  const notify = all.find((d) => d.domain === "notify");
  return Object.keys(notify?.services ?? {})
    .filter((s) => s.startsWith("alexa_media") && s !== "alexa_media")
    .map((s) => ({ service: s, label: s.replace(/^alexa_media_/, "").replace(/_/g, " ") }));
}

export async function alexaSay(service: string, message: string, type: "announce" | "tts" = "tts") {
  if (!/^alexa_media(_[a-z0-9_]+)?$/.test(service)) throw new HaError("Alexa no válida");
  return callService("notify", service, { message, data: { type } });
}
