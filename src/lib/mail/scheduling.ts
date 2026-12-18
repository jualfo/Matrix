import type { OutgoingMail } from "./types";

export function scheduledTime(iso: string, now = Date.now()) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at) || at <= now || at > now + 366 * 86400000) throw new Error("Elige una fecha futura dentro del próximo año.");
  return at;
}

export function packMail(accountId: string, mail: OutgoingMail) {
  const files = mail.attachments ?? [];
  if (files.reduce((n, f) => n + f.content.length, 0) > 5 * 1024 * 1024) throw new Error("Para programar, los adjuntos deben sumar como máximo 5 MB.");
  return JSON.stringify({ accountId, mail: { ...mail, attachments: files.map(f => ({ ...f, content: f.content.toString("base64") })) } });
}

export function unpackMail(json: string): { accountId: string; mail: OutgoingMail } {
  const { accountId, mail } = JSON.parse(json);
  mail.attachments = mail.attachments.map((f: { content: string }) => ({ ...f, content: Buffer.from(f.content, "base64") }));
  return { accountId, mail };
}
