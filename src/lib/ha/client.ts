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

// ─── Portal completo ────────────────────────────────────────────

const SVC = /^[a-z0-9_]+$/;
const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/** Llama un servicio y devuelve su respuesta (p. ej. todo.get_items, weather.get_forecasts). */
export async function callServiceResponse<T = unknown>(domain: string, service: string, data: Record<string, unknown> = {}) {
  if (!SVC.test(domain) || !SVC.test(service)) throw new HaError("Servicio no válido");
  return req<{ changed_states: HaState[]; service_response: T }>(await need(), `/api/services/${domain}/${service}?return_response`, { method: "POST", body: JSON.stringify(data) });
}

export type HaServiceDef = { name?: string; description?: string; fields?: Record<string, { name?: string; description?: string; example?: unknown; required?: boolean; selector?: Record<string, unknown> }>; target?: unknown; response?: { optional?: boolean } };
export async function haServicesFull() {
  return req<{ domain: string; services: Record<string, HaServiceDef> }[]>(await need(), "/api/services");
}

/** Historial de estados (mínimo, sin atributos salvo el primero). */
export async function haHistory(entityIds: string[], start: Date, end = new Date()) {
  const ids = entityIds.filter((e) => ENTITY.test(e)).slice(0, 12);
  if (!ids.length) return [];
  const q = new URLSearchParams({ filter_entity_id: ids.join(","), end_time: end.toISOString(), minimal_response: "", significant_changes_only: "" });
  return req<{ entity_id?: string; state: string; last_changed: string; attributes?: Record<string, unknown> }[][]>(await need(), `/api/history/period/${encodeURIComponent(start.toISOString())}?${q}`);
}

export type LogEntry = { when: string; name?: string; message?: string; entity_id?: string; state?: string; domain?: string; context_user_id?: string; context_event_type?: string; context_domain?: string; context_service?: string; context_entity_id?: string; context_name?: string };
export async function haLogbook(start: Date, entityId?: string, end = new Date()) {
  const q = new URLSearchParams({ end_time: end.toISOString() });
  if (entityId) {
    if (!ENTITY.test(entityId)) throw new HaError("Entidad no válida");
    q.set("entity", entityId);
  }
  return req<LogEntry[]>(await need(), `/api/logbook/${encodeURIComponent(start.toISOString())}?${q}`);
}

export async function renderTemplate(template: string) {
  const res = await req<Response>(await need(), "/api/template", { method: "POST", body: JSON.stringify({ template }), raw: true });
  return res.text();
}

export async function fireEvent(type: string, data: Record<string, unknown>) {
  if (!/^[a-zA-Z0-9_.]+$/.test(type)) throw new HaError("Tipo de evento no válido");
  return req<{ message: string }>(await need(), `/api/events/${type}`, { method: "POST", body: JSON.stringify(data) });
}

export async function setEntityState(entityId: string, state: string, attributes: Record<string, unknown>) {
  if (!ENTITY.test(entityId)) throw new HaError("Entidad no válida");
  return req<HaState>(await need(), `/api/states/${entityId}`, { method: "POST", body: JSON.stringify({ state, attributes }) });
}

export async function haErrorLog() {
  const res = await req<Response>(await need(), "/api/error_log", { raw: true });
  return res.text();
}

export async function checkConfig() {
  return req<{ result: "valid" | "invalid"; errors: string | null; warnings?: string | null }>(await need(), "/api/config/core/check_config", { method: "POST" });
}

export async function haEvents() {
  return req<{ event: string; listener_count: number }[]>(await need(), "/api/events");
}

/** Configuración editable de automatizaciones, scripts y escenas (la misma API que usa el editor de HA). */
export type ConfigKind = "automation" | "script" | "scene";
const cfgId = (id: string) => {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new HaError("Identificador no válido");
  return id;
};
export async function getHaConfig(kind: ConfigKind, id: string) {
  return req<Record<string, unknown>>(await need(), `/api/config/${kind}/config/${cfgId(id)}`);
}
export async function saveHaConfig(kind: ConfigKind, id: string, config: Record<string, unknown>) {
  const r = await req<{ result: string }>(await need(), `/api/config/${kind}/config/${cfgId(id)}`, { method: "POST", body: JSON.stringify(config) });
  // Recarga para que el cambio surta efecto.
  await callService(kind === "automation" ? "automation" : kind, "reload", {}).catch(() => null);
  return r;
}
export async function deleteHaConfig(kind: ConfigKind, id: string) {
  return req<{ result: string }>(await need(), `/api/config/${kind}/config/${cfgId(id)}`, { method: "DELETE" });
}

/** Imagen de HA (portada de un reproductor, foto de una persona, imagen de una entidad) vía Matrix. */
export async function haImage(path: string) {
  if (!/^\/api\/(media_player_proxy|image_proxy|camera_proxy|brands|image)\//.test(path) && !/^\/local\//.test(path)) throw new HaError("Ruta de imagen no permitida");
  return req<Response>(await need(), path, { raw: true });
}
