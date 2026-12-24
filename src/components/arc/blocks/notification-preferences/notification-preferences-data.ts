/** Alertas de Matrix para el bloque «Notification preferences»: eventos reales y por dónde llegan. */

export type ChannelId = "email" | "push" | "webhook" | "inApp";

export interface Channel {
  id: ChannelId;
  label: string;
  /** Short label for narrow layouts. */
  short: string;
}

export interface EventPreview {
  /** Person who triggered the event, as a media person id. Omit for system events. */
  actor?: { name: string; src: string };
  /** Email subject line and the preheader that follows it in the inbox. */
  email: { subject: string; preheader: string };
  /** Push banner title and body. */
  push?: { title: string; body: string };
  /** Mensaje del webhook: una línea y un detalle opcional. */
  webhook: { lead: string; detail?: string };
  /** In-app notification row. */
  inApp: { text: string; context: string };
}

export interface NotificationEvent {
  id: string;
  label: string;
  /** Channels that are always on and cannot be changed, with the reason. */
  locked?: Partial<Record<ChannelId, string>>;
  /** When set, the row cannot be muted and this explains why. */
  unmutable?: string;
  preview: EventPreview;
}

export interface EventCategory {
  id: string;
  label: string;
  events: NotificationEvent[];
}

export interface Project {
  id: string;
  name: string;
  /** Owner shown under the name in the drawer. */
  lead: string;
}

export type Routing = Record<string, Record<ChannelId, boolean>>;
export type Overrides = Record<string, Record<string, Partial<Record<ChannelId, boolean>>>>;

export const channels: Channel[] = [
  { id: "inApp", label: "Matrix", short: "Matrix" },
  { id: "email", label: "Correo", short: "Correo" },
  { id: "webhook", label: "Webhook", short: "Webhook" },
];

const ev = (id: string, label: string, title: string, detail: string, context: string): NotificationEvent => ({
  id,
  label,
  preview: {
    email: { subject: title, preheader: detail },
    webhook: { lead: title, detail },
    inApp: { text: title, context },
  },
});

export const categories: EventCategory[] = [
  {
    id: "infra",
    label: "Infraestructura",
    events: [
      ev("monitor.down", "Un monitor se cae", "🔴 Web principal está caído", "https://juliojimenezdev.com · sin respuesta en 10 s", "Infra · Monitores"),
      ev("monitor.up", "Un monitor vuelve", "🔵 Web principal volvió a funcionar", "https://juliojimenezdev.com · 182 ms", "Infra · Monitores"),
      ev("ssl.expiring", "SSL a punto de vencer", "🟠 SSL de juliojimenezdev.com vence en 12 días", "Renueva el certificado antes de que el navegador avise a tus visitas.", "Infra · Dominios"),
      ev("domain.expiring", "Dominio a punto de vencer", "🟠 El dominio juliojimenezdev.com vence en 20 días", "Renuévalo en el registrador para no perderlo.", "Infra · Dominios"),
      ev("dns.changed", "Cambia un registro DNS", "🟠 Cambió el registro A de juliojimenezdev.com", "Antes 203.0.113.10 · ahora 203.0.113.24", "Infra · DNS"),
    ],
  },
  {
    id: "money",
    label: "Dinero",
    events: [
      ev("ecf.rejected", "La DGII rechaza un e-CF", "🔴 La DGII rechazó el E310000000123", "Código 1: el RNC del comprador no está activo.", "Facturación · e-CF"),
      ev("invoice.overdue", "Factura vencida", "🟠 Cliente Demo: factura vencida hace 7 días", "RD$45,000.00 pendientes de cobro.", "Facturación"),
      ev("market.price", "Alerta de precio", "🟠 AAPL subió de 250", "Precio actual 251.32 USD", "Mercado · Alertas"),
    ],
  },
  {
    id: "agenda",
    label: "Agenda",
    events: [
      ev("booking.new", "Nueva cita", "🔵 Nueva cita: Ana Pérez", "Consulta de 30 min · jueves 10:00", "Reservas"),
      ev("booking.cancelled", "Cita cancelada", "🔵 Cita cancelada: Ana Pérez", "Consulta de 30 min · jueves 10:00", "Reservas"),
      ev("files.received", "Un cliente envía documentos", "🔵 Ana Pérez envió los documentos: Datos para la web", "4 archivos en Proyecto › Archivos › Del cliente", "Proyectos · Archivos"),
      ev("finance.due", "Pagos vencidos o por vencer", "🟠 2 pagos vencidos y 1 por vencer", "Alquiler (RD$25,000.00, 2026-12-05) · Hosting (US$12.00, 2026-12-24)", "Finanzas · Por pagar"),
      ev("instagram.lead", "Contacto de Instagram", "🔵 Nuevo contacto de Instagram: Ana Pérez", "WEB · WhatsApp +18095550100", "Instagram"),
    ],
  },
];

export const defaultRouting: Routing = Object.fromEntries(
  categories.flatMap((c) => c.events).map((e) => [e.id, { inApp: true, email: false, webhook: false, push: false }]),
) as Routing;
export const defaultMuted: string[] = [];
export const projects: Project[] = [];
export const defaultOverrides: Overrides = {};
export const recipient = { name: "Tú", email: "tu correo", workspace: "Matrix" };
