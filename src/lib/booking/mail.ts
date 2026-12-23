import "server-only";
import { getBillingSettings } from "@/lib/billing/settings";
import { brandedEmail, type EmailBlock } from "@/lib/mail/branded";
import { bookingIcs, googleCalendarLink } from "./ics";

export type BookingMailInput = {
  id: string;
  typeName: string;
  start: Date;
  end: Date;
  durationMin: number;
  /** Lugar escrito en el tipo de cita (dirección, Zoom…), si lo hay. */
  location: string | null;
  meetUrl: string | null;
  /** El tipo de cita lleva Meet, pero no se pudo crear (se enviará luego). */
  meetPending: boolean;
  name: string;
  email: string;
  phone: string | null;
  notes: string | null;
  cancelUrl: string;
};

const fmt = (d: Date) => new Intl.DateTimeFormat("es-DO", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Santo_Domingo" }).format(d);
const day = (d: Date) => new Intl.DateTimeFormat("es-DO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "America/Santo_Domingo" }).format(d);
const hour = (d: Date) => new Intl.DateTimeFormat("es-DO", { hour: "numeric", minute: "2-digit", timeZone: "America/Santo_Domingo" }).format(d);

/** Correo de cita confirmada con todo: fecha, Meet, lugar, datos del cliente, «añadir al calendario» (.ics) y cancelar. */
export async function bookingConfirmationMail(b: BookingMailInput) {
  const s = await getBillingSettings();
  const who = s.nombreComercial || s.razonSocial || "Julio Jiménez";
  const when = fmt(b.start);
  const place = b.meetUrl ? "Videollamada por Google Meet" : b.location ?? (b.meetPending ? "Videollamada por Google Meet (enlace por confirmar)" : "Por confirmar");
  const summary = `${b.typeName} con ${who}`;
  const description = [
    `${b.typeName} con ${who}.`,
    b.meetUrl ? `Google Meet: ${b.meetUrl}` : b.location ? `Lugar: ${b.location}` : "",
    b.notes ? `Notas: ${b.notes}` : "",
    `Cancelar: ${b.cancelUrl}`,
  ]
    .filter(Boolean)
    .join("\n");
  const ics = bookingIcs({ uid: `${b.id}@matrix.juliojimenezdev.com`, start: b.start, end: b.end, title: summary, description, location: b.meetUrl ?? b.location ?? undefined, url: b.meetUrl, organizer: s.correo ? { name: who, email: s.correo } : null });
  const addToGoogle = googleCalendarLink({ start: b.start, end: b.end, title: summary, description, location: b.meetUrl ?? b.location ?? undefined });

  const blocks: EmailBlock[] = [
    { kind: "p", text: `Hola ${b.name.split(" ")[0]}, tu cita quedó confirmada para el **${when}** (hora de Santo Domingo).` },
    b.meetUrl
      ? { kind: "button", label: "Unirse a Google Meet", href: b.meetUrl }
      : { kind: "button", label: "Añadir a Google Calendar", href: addToGoogle },
    {
      kind: "details",
      rows: [
        ["Cita", b.typeName],
        ["Fecha", day(b.start)],
        ["Hora", `${hour(b.start)} – ${hour(b.end)} (GMT−4)`],
        ["Duración", `${b.durationMin} minutos`],
        ["Modalidad", place],
        ...(b.meetUrl ? ([["Enlace de Meet", b.meetUrl]] as [string, string][]) : []),
        ...(b.location && b.meetUrl ? ([["Lugar", b.location]] as [string, string][]) : []),
        ["Con", who],
      ],
    },
    {
      kind: "details",
      rows: [
        ["Tu nombre", b.name],
        ["Tu correo", b.email],
        ...(b.phone ? ([["Tu teléfono", b.phone]] as [string, string][]) : []),
        ...(b.notes ? ([["Lo que nos contaste", b.notes]] as [string, string][]) : []),
      ],
    },
    ...(b.meetPending ? [{ kind: "note" as const, text: "Te enviaremos el enlace de la videollamada antes de la cita." }] : []),
    ...(b.meetUrl ? [{ kind: "button" as const, label: "Añadir a Google Calendar", href: addToGoogle }] : []),
    { kind: "note", text: "También adjuntamos la cita en un archivo de calendario (.ics): ábrelo para añadirla a Apple Calendar u Outlook. ¿No puedes asistir? Cancélala para liberar el espacio:" },
    { kind: "button", label: "Cancelar la cita", href: b.cancelUrl },
  ];

  const mail = await brandedEmail({
    preheader: `${b.typeName} · ${when}${b.meetUrl ? " · Google Meet" : ""}`,
    eyebrow: "Cita confirmada",
    illustration: "cita",
    meta: ["Duración", `${b.durationMin} min`],
    title: b.typeName,
    blocks,
    steps: {
      title: "Antes de la cita",
      items: [
        b.meetUrl ? "Entra con el botón **«Unirse a Google Meet»** unos minutos antes. Funciona desde el navegador; en el celular, con la app Google Meet." : "Guarda la fecha en tu calendario con el archivo adjunto o el botón de Google Calendar.",
        "Ten a mano lo que quieras mostrar o preguntar.",
        "Si no puedes asistir, cancela con el botón para liberar el espacio.",
      ],
    },
    signoff: "Gracias por reservar.",
  });
  return { ...mail, attachments: [{ filename: "cita.ics", content: Buffer.from(ics, "utf8"), contentType: "text/calendar; charset=utf-8; method=PUBLISH" }] };
}
