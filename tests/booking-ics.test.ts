import { describe, expect, it } from "vitest";
import { bookingIcs, foldLine, googleCalendarLink } from "@/lib/booking/ics";

const ev = { uid: "abc@matrix", start: new Date("2026-12-29T14:00:00Z"), end: new Date("2026-12-29T14:30:00Z"), title: "Reunión, con Julio; demo", description: "Línea 1\nLínea 2", location: "https://meet.google.com/abc-defg-hij", url: "https://meet.google.com/abc-defg-hij", organizer: { name: "Julio Jiménez", email: "info@example.com" }, now: new Date("2026-12-22T10:00:00Z") };

describe("bookingIcs", () => {
  it("arma un evento válido con hora en UTC, textos escapados y aviso", () => {
    const ics = bookingIcs(ev);
    expect(ics).toContain("DTSTART:20261229T140000Z");
    expect(ics).toContain("DTEND:20261229T143000Z");
    expect(ics).toContain("SUMMARY:Reunión\\, con Julio\\; demo");
    expect(ics).toContain("DESCRIPTION:Línea 1\\nLínea 2");
    expect(ics).toContain("URL:https://meet.google.com/abc-defg-hij");
    expect(ics).toContain("TRIGGER:-PT15M");
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("pliega sin partir caracteres", () => {
    const folded = foldLine("DESCRIPTION:" + "ñ".repeat(60));
    expect(folded.split("\r\n ").join("")).toBe("DESCRIPTION:" + "ñ".repeat(60));
    expect(folded.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
  it("enlace de Google Calendar con fechas", () => {
    const url = googleCalendarLink(ev);
    expect(url).toContain("action=TEMPLATE");
    expect(url).toContain("dates=20261229T140000Z%2F20261229T143000Z");
  });
});
