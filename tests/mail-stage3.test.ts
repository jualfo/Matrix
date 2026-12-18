import { expect, it } from "vitest";
import { gmailFilters, imapFilters, mailFilters } from "../src/lib/mail/search";
import { packMail, unpackMail, scheduledTime } from "../src/lib/mail/scheduling";

it("busca por remitente, destinatario, asunto y fecha final inclusiva", () => {
  const filters = mailFilters({ de: " Ana ", para: "equipo", asunto: "Plan anual", desde: "2026-12-01", hasta: "2026-12-31" });
  expect(gmailFilters(filters)).toBe('from:"Ana" to:"equipo" subject:"Plan anual" after:2026/12/01 before:2027/01/01');
  expect(imapFilters(filters)).toEqual({ from: "Ana", to: "equipo", subject: "Plan anual", since: new Date("2026-12-01"), before: new Date("2027-01-01") });
  expect(gmailFilters(mailFilters({ desde: "2026-02-30", hasta: "mal" }))).toBe("");
});

it("valida el horario de programación y convierte la hora dominicana", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  expect(scheduledTime("2026-12-01T09:00:00-04:00", now)).toBe(now + 3600000);
  for (const value of ["", "2026-12-01T08:00:00-04:00", "2029-01-01"]) expect(() => scheduledTime(value, now)).toThrow();
});

it("mantiene la cuenta, el hilo y los bytes del adjunto al programar", () => {
  const mail = { to: "a@example.org", subject: "Resumen", text: "Adjunto", threadId: "thread", attachments: [{ filename: "a.pdf", content: Buffer.from([0,255,10]) }] };
  expect(unpackMail(packMail("a", mail))).toEqual({ accountId: "a", mail });
  mail.attachments[0].content = Buffer.alloc(5 * 1024 * 1024 + 1);
  expect(() => packMail("a", mail)).toThrow(/5 MB/);
});
