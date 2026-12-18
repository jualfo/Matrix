"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { HaError, alexaSay, callService, removeHa, saveHa } from "@/lib/ha/client";
import { ALLOWED } from "@/lib/ha/allowed";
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

export async function haCall(domain: string, service: string, data: Record<string, unknown>): Promise<HaState> {
  try {
    const { user } = await authorize("infra.manage");
    if (!ALLOWED[domain]?.includes(service)) return { error: `Acción no permitida: ${domain}.${service}` };
    const entity = String(data.entity_id ?? "");
    if (entity && !entity.startsWith(`${domain}.`) && !(domain === "media_player" && entity.startsWith("media_player."))) return { error: "Entidad no válida" };
    await callService(domain, service, data);
    if (["lock", "alarm_control_panel", "automation", "climate"].includes(domain))
      await recordActivity({ actorId: user.id, verb: "ha.service", entityType: "settings", summary: `Casa: ${domain}.${service} ${entity}` });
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
