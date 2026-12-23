/**
 * Archivo de calendario (.ics) de una cita, para que el cliente la añada a su calendario con un toque
 * (Google, Apple, Outlook). Puro y con tests.
 */
export type IcsEvent = { uid: string; start: Date; end: Date; title: string; description?: string; location?: string; url?: string | null; organizer?: { name: string; email: string } | null; now?: Date };

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const text = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Pliega líneas largas a 75 octetos como pide el estándar (RFC 5545), sin partir caracteres UTF-8. */
export function foldLine(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function bookingIcs(e: IcsEvent): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Matrix//Reservas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${stamp(e.now ?? new Date())}`,
    `DTSTART:${stamp(e.start)}`,
    `DTEND:${stamp(e.end)}`,
    `SUMMARY:${text(e.title)}`,
    e.description ? `DESCRIPTION:${text(e.description)}` : "",
    e.location ? `LOCATION:${text(e.location)}` : "",
    e.url ? `URL:${e.url}` : "",
    e.organizer ? `ORGANIZER;CN=${text(e.organizer.name)}:mailto:${e.organizer.email}` : "",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Recordatorio",
    "TRIGGER:-PT15M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Enlace «Añadir a Google Calendar» con los datos de la cita. */
export function googleCalendarLink(e: Pick<IcsEvent, "start" | "end" | "title" | "description" | "location">): string {
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(e.start)}/${stamp(e.end)}`, ctz: "America/Santo_Domingo" });
  if (e.description) q.set("details", e.description);
  if (e.location) q.set("location", e.location);
  return `https://calendar.google.com/calendar/render?${q}`;
}
