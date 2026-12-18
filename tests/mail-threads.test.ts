import { expect, it } from "vitest";
import { conversations, imapThread } from "../src/lib/mail/threads";
import type { MailSummary } from "../src/lib/mail/types";

function message(id: string, accountId: string, threadId?: string): MailSummary {
  return { id, accountId, threadId, subject: "Factura", date: "", snippet: "", to: "",
    from: { name: "", address: "" }, unread: false, starred: false, hasAttachments: false };
}

it("agrupa por cuenta e hilo, manteniendo el orden y los mensajes sin hilo", () => {
  const rows = [message("1", "a", "x"), message("2", "b", "x"), message("3", "a", "x"),
    message("4", "a"), message("5", "a")];
  expect(conversations(rows).map(group => group.map(m => m.id))).toEqual([["1","3"], ["2"], ["4"], ["5"]]);
});

it("reconoce cabeceras IMAP plegadas y la raíz del hilo", () => {
  expect(imapThread("Subject: Factura\r\nReferences:\r\n <root@x> <parent@x>\r\n", "<parent@x>", "<new@x>")).toBe("<root@x>");
  expect(imapThread(undefined, "<root@x>", "<new@x>")).toBe("<root@x>");
  expect(imapThread(undefined, undefined, "<root@x>")).toBe("<root@x>");
  expect(imapThread()).toBeUndefined();
});
