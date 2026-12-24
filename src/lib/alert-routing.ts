/**
 * Enrutado de alertas: qué evento llega por qué canal (Matrix, correo, webhook).
 * Lo edita el bloque «Notification preferences» en Ajustes y lo aplica raiseAlert(). Puro y con tests.
 */
import { z } from "zod";

export const ALERT_CHANNELS = ["inApp", "email", "webhook"] as const;
export type AlertChannel = (typeof ALERT_CHANNELS)[number];

export const ALERT_EVENTS = [
  "monitor.down",
  "monitor.up",
  "ssl.expiring",
  "domain.expiring",
  "dns.changed",
  "ecf.rejected",
  "invoice.overdue",
  "market.price",
  "booking.new",
  "booking.cancelled",
  "files.received",
  "finance.due",
  "instagram.lead",
] as const;
export type AlertEvent = (typeof ALERT_EVENTS)[number];

export type AlertRouting = { routing: Record<AlertEvent, Record<AlertChannel, boolean>>; muted: AlertEvent[] };

const all = { inApp: true, email: true, webhook: true };
const inAppOnly = { inApp: true, email: false, webhook: false };

/** Lo que Matrix hacía antes de existir esta pantalla: las alertas con `notify: true` iban también por correo y webhook. */
export const DEFAULT_ALERT_ROUTING: AlertRouting = {
  routing: {
    "monitor.down": all,
    "monitor.up": all,
    "ssl.expiring": all,
    "domain.expiring": all,
    "dns.changed": all,
    "ecf.rejected": all,
    "invoice.overdue": inAppOnly,
    "market.price": inAppOnly,
    "booking.new": inAppOnly,
    "booking.cancelled": inAppOnly,
    "files.received": all,
    "finance.due": all,
    "instagram.lead": all,
  },
  muted: [],
};

const cell = z.object({ inApp: z.boolean(), email: z.boolean(), webhook: z.boolean() });
export const alertRoutingSchema = z.object({
  routing: z.object(Object.fromEntries(ALERT_EVENTS.map((e) => [e, cell])) as Record<AlertEvent, typeof cell>),
  muted: z.array(z.enum(ALERT_EVENTS)).max(ALERT_EVENTS.length),
});

/** Valores guardados (quizá de una versión anterior, con eventos de menos) completados con los de fábrica. */
export function normalizeRouting(raw: unknown): AlertRouting {
  const v = (raw ?? {}) as Partial<AlertRouting>;
  const routing = { ...DEFAULT_ALERT_ROUTING.routing };
  for (const e of ALERT_EVENTS) {
    const r = cell.safeParse(v.routing?.[e]);
    if (r.success) routing[e] = r.data;
  }
  const muted = Array.isArray(v.muted) ? v.muted.filter((e): e is AlertEvent => (ALERT_EVENTS as readonly string[]).includes(e)) : [];
  return { routing, muted: [...new Set(muted)] };
}

/** Canales por los que sale un evento. Sin evento conocido: el comportamiento de antes (`notify`). */
export function deliveryFor(settings: AlertRouting, event: AlertEvent | undefined, notify = false): Record<AlertChannel, boolean> {
  if (!event) return { inApp: true, email: notify, webhook: notify };
  if (settings.muted.includes(event)) return { inApp: false, email: false, webhook: false };
  return settings.routing[event];
}
