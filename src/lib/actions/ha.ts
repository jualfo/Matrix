"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import {
  HaError,
  alexaSay,
  callService,
  callServiceResponse,
  checkConfig,
  deleteHaConfig,
  fireEvent,
  getHaConfig,
  removeHa,
  renderTemplate,
  saveHa,
  saveHaConfig,
  setEntityState,
  type ConfigKind,
} from "@/lib/ha/client";
import { CRITICAL, NOISY } from "@/lib/ha/allowed";
import { toActionError, type ActionState } from "./result";

export type HaState = (ActionState & { info?: string }) | undefined;
const fail = (e: unknown): HaState => (e instanceof HaError ? { error: e.message } : toActionError(e));

export async function connectHa(_prev: HaState, form: FormData): Promise<HaState> {
  try {
    const { user } = await authorize("infra.manage");
    const { url, token } = z.object({ url: z.string().min(4, "Pon la dirección de Home Assistant"), token: z.string().min(20, "Pega el token de larga duración") }).parse(Object.fromEntries(form));
    const cfg = await saveHa(url, token);
    await recordActivity({ actorId: user.id, verb: "ha.connected", entityType: "settings", summary: `Conectó Home Assistant (${cfg.location_name})` });
    revalidatePath("/casa", "layout");
    return { ok: true, info: `Conectado a «${cfg.location_name}» (Home Assistant ${cfg.version}).` };
  } catch (e) {
    return fail(e);
  }
}

export async function disconnectHa() {
  const { user } = await authorize("infra.manage");
  await removeHa();
  await recordActivity({ actorId: user.id, verb: "ha.disconnected", entityType: "settings", summary: "Desconectó Home Assistant" });
  revalidatePath("/casa", "layout");
}

/**
 * Cualquier servicio de Home Assistant (el portal hace lo mismo que HA). Los críticos (reiniciar o
 * detener HA, desbloquear, desarmar…) exigen `confirmed` y quedan en la actividad; todo lo que no sea
 * encender/apagar cosas también se registra.
 */
export async function haCall(domain: string, service: string, data: Record<string, unknown>, opts: { confirmed?: boolean; response?: boolean } = {}): Promise<{ ok?: boolean; error?: string; response?: unknown }> {
  try {
    const { user } = await authorize("infra.manage");
    if (!/^[a-z0-9_]+$/.test(domain) || !/^[a-z0-9_]+$/.test(service)) return { error: "Servicio no válido" };
    const key = `${domain}.${service}`;
    if (CRITICAL.has(key) && !opts.confirmed) return { error: `«${key}» necesita confirmación.` };
    const entity = Array.isArray(data.entity_id) ? data.entity_id.join(", ") : String(data.entity_id ?? "");
    let response: unknown;
    if (opts.response) response = (await callServiceResponse(domain, service, data)).service_response;
    else await callService(domain, service, data);
    if (!NOISY.has(service))
      await recordActivity({ actorId: user.id, verb: "ha.service", entityType: "settings", summary: `Casa: ${key}${entity ? ` ${entity}` : ""}`.slice(0, 250) });
    return { ok: true, response };
  } catch (e) {
    return { error: fail(e)?.error ?? "Error" };
  }
}

export async function haTemplate(template: string): Promise<{ result?: string; error?: string }> {
  try {
    await authorize("infra.manage");
    return { result: await renderTemplate(z.string().max(20_000).parse(template)) };
  } catch (e) {
    return { error: e instanceof HaError ? e.message.replace(/^Home Assistant \d+: /, "") : "No se pudo evaluar" };
  }
}

export async function haFireEvent(type: string, data: Record<string, unknown>): Promise<HaState> {
  try {
    const { user } = await authorize("infra.manage");
    await fireEvent(type, data);
    await recordActivity({ actorId: user.id, verb: "ha.event", entityType: "settings", summary: `Casa: evento ${type}` });
    return { ok: true, info: `Evento «${type}» lanzado.` };
  } catch (e) {
    return fail(e);
  }
}

export async function haSetState(entityId: string, state: string, attributes: Record<string, unknown>): Promise<HaState> {
  try {
    const { user } = await authorize("infra.manage");
    await setEntityState(entityId, state, attributes);
    await recordActivity({ actorId: user.id, verb: "ha.state", entityType: "settings", summary: `Casa: estado de ${entityId} = ${state}`.slice(0, 250) });
    return { ok: true, info: "Estado actualizado (solo en la representación de HA; el dispositivo no cambia)." };
  } catch (e) {
    return fail(e);
  }
}

export async function haCheckConfig(): Promise<HaState> {
  try {
    await authorize("infra.manage");
    const r = await checkConfig();
    return r.result === "valid" ? { ok: true, info: "La configuración es válida." } : { error: r.errors ?? "La configuración tiene errores." };
  } catch (e) {
    return fail(e);
  }
}

const kind = z.enum(["automation", "script", "scene"]);
export async function haLoadConfig(k: ConfigKind, id: string): Promise<{ config?: Record<string, unknown>; error?: string }> {
  try {
    await authorize("infra.manage");
    return { config: await getHaConfig(kind.parse(k), id) };
  } catch (e) {
    return { error: e instanceof HaError ? (e.message.includes(" 404") ? "Este elemento no se puede editar desde la interfaz (está en YAML)." : e.message) : "No se pudo leer" };
  }
}

export async function haSaveConfig(k: ConfigKind, id: string, config: Record<string, unknown>): Promise<HaState> {
  try {
    const { user } = await authorize("infra.manage");
    await saveHaConfig(kind.parse(k), id, config);
    await recordActivity({ actorId: user.id, verb: "ha.config", entityType: "settings", summary: `Casa: guardó ${k} «${String(config.alias ?? config.name ?? id)}»` });
    revalidatePath("/casa", "layout");
    return { ok: true, info: "Guardado y recargado en Home Assistant." };
  } catch (e) {
    return fail(e);
  }
}

export async function haDeleteConfig(k: ConfigKind, id: string): Promise<HaState> {
  try {
    const { user } = await authorize("infra.manage");
    await deleteHaConfig(kind.parse(k), id);
    await recordActivity({ actorId: user.id, verb: "ha.config", entityType: "settings", summary: `Casa: eliminó ${k} ${id}` });
    revalidatePath("/casa", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function alexaSpeak(_prev: HaState, form: FormData): Promise<HaState> {
  try {
    const { user } = await authorize("infra.manage");
    const input = z
      .object({ target: z.string().min(1, "Elige una Alexa"), message: z.string().trim().min(1, "Escribe el mensaje").max(500), mode: z.enum(["tts", "announce", "command"]) })
      .parse(Object.fromEntries(form));
    if (input.mode === "command") {
      // Comando como si se lo dijeras a Alexa («enciende la tele»), con Alexa Media Player.
      if (!input.target.startsWith("media_player.")) return { error: "Para comandos elige un dispositivo Echo." };
      await callService("media_player", "play_media", { entity_id: input.target, media_content_id: input.message, media_content_type: "custom" });
    } else await alexaSay(input.target, input.message, input.mode);
    await recordActivity({ actorId: user.id, verb: "ha.alexa", entityType: "settings", summary: `Alexa (${input.mode === "command" ? "comando" : "voz"}): ${input.message.slice(0, 120)}` });
    return { ok: true, info: input.mode === "command" ? "Comando enviado a Alexa." : "Alexa lo está diciendo." };
  } catch (e) {
    return fail(e);
  }
}
