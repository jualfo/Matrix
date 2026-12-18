import "server-only";
import { ImapFlow, type FetchMessageObject, type ListResponse } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import type { MailAccount } from "@/db/schema";
import { open } from "@/lib/vault";
import type { ListResult, MailFolder, MailFull, MailProvider, MailSummary, OutgoingMail } from "./types";

/** Id del mensaje en IMAP: "<carpeta>|<uid>" codificado. */
const encodeId = (box: string, uid: number) => Buffer.from(`${box}|${uid}`).toString("base64url");
const decodeId = (id: string) => {
  const [box, uid] = Buffer.from(id, "base64url").toString("utf8").split("|");
  return { box, uid: Number(uid) };
};

export function imapProvider(account: MailAccount): MailProvider {
  const password = account.password ? open(account.password) : "";
  const user = account.username || account.email;
  let client: ImapFlow | null = null;
  let boxes: ListResponse[] | null = null;

  async function connect() {
    if (client) return client;
    client = new ImapFlow({
      host: account.imapHost ?? "",
      port: account.imapPort ?? 993,
      secure: (account.imapPort ?? 993) === 993,
      auth: { user, pass: password },
      logger: false,
      socketTimeout: 20_000,
    });
    await client.connect();
    return client;
  }

  async function folderPath(folder: MailFolder | "archive" | "trash" | "inbox"): Promise<string | null> {
    const c = await connect();
    boxes ??= await c.list();
    const use: Record<string, string> = { sent: "\\Sent", trash: "\\Trash", archive: "\\Archive" };
    if (folder === "inbox" || folder === "unread") return "INBOX";
    if (folder === "starred") return "INBOX";
    const special = boxes.find((b) => b.specialUse === use[folder]);
    if (special) return special.path;
    const byName: Record<string, RegExp> = { sent: /^(sent|enviados|sent items|inbox\.sent)$/i, trash: /^(trash|papelera|deleted|inbox\.trash)$/i, archive: /^(archive|archivo|inbox\.archive)$/i };
    return boxes.find((b) => byName[folder]?.test(b.path) || byName[folder]?.test(b.name))?.path ?? null;
  }

  function toSummary(box: string, m: FetchMessageObject): MailSummary {
    const from = m.envelope?.from?.[0];
    const flags = m.flags ?? new Set<string>();
    return {
      id: `${account.id}:${encodeId(box, m.uid)}`,
      accountId: account.id,
      from: { name: from?.name || from?.address || "", address: (from?.address ?? "").toLowerCase() },
      to: (m.envelope?.to ?? []).map((a) => a.address).join(", "),
      subject: m.envelope?.subject || "(sin asunto)",
      snippet: "",
      date: (m.internalDate instanceof Date ? m.internalDate : new Date(m.envelope?.date ?? Date.now())).toISOString(),
      unread: !flags.has("\\Seen"),
      starred: flags.has("\\Flagged"),
      hasAttachments: JSON.stringify(m.bodyStructure ?? {}).includes('"disposition":"attachment"'),
    };
  }

  return {
    async list({ folder, query, cursor, limit }): Promise<ListResult> {
      const c = await connect();
      const box = await folderPath(folder);
      if (!box) return { messages: [], cursor: null };
      const lock = await c.getMailboxLock(box);
      try {
        const criteria: Record<string, unknown> = {};
        if (folder === "unread") criteria.seen = false;
        if (folder === "starred") criteria.flagged = true;
        if (query) criteria.or = [{ subject: query }, { from: query }, { to: query }, { body: query }];
        const all = Object.keys(criteria).length ? ((await c.search(criteria, { uid: true })) || []) : null;
        let uids: number[];
        if (all) {
          uids = all.sort((a, b) => b - a);
        } else {
          // Sin filtro: recorremos por UID descendente.
          const res = (await c.search({ all: true }, { uid: true })) || [];
          uids = res.sort((a, b) => b - a);
        }
        const start = cursor ? uids.findIndex((u) => u < Number(cursor)) : 0;
        const page = start < 0 ? [] : uids.slice(start, start + limit);
        if (!page.length) return { messages: [], cursor: null };
        const messages: MailSummary[] = [];
        for await (const m of c.fetch(page, { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true }, { uid: true })) {
          messages.push(toSummary(box, m));
        }
        messages.sort((a, b) => b.date.localeCompare(a.date));
        const last = page[page.length - 1];
        return { messages, cursor: uids.length > start + limit ? String(last) : null };
      } finally {
        lock.release();
      }
    },

    async get(providerId): Promise<MailFull> {
      const { box, uid } = decodeId(providerId);
      const c = await connect();
      const lock = await c.getMailboxLock(box);
      try {
        const m = await c.fetchOne(String(uid), { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, source: true }, { uid: true });
        if (!m || !m.source) throw new Error("Mensaje no encontrado");
        const parsed = await simpleParser(m.source);
        const base = toSummary(box, m);
        const addr = (v: typeof parsed.cc) => (Array.isArray(v) ? v.map((x) => x.text).join(", ") : (v?.text ?? ""));
        return {
          ...base,
          id: `${account.id}:${providerId}`,
          snippet: (parsed.text ?? "").slice(0, 160),
          cc: addr(parsed.cc),
          replyTo: addr(parsed.replyTo),
          messageId: parsed.messageId ?? "",
          references: Array.isArray(parsed.references) ? parsed.references.join(" ") : (parsed.references ?? ""),
          html: parsed.html || null,
          text: parsed.text ?? null,
          attachments: parsed.attachments.map((a, i) => ({
            id: String(i),
            filename: a.filename ?? `adjunto-${i + 1}`,
            size: a.size,
            mimeType: a.contentType,
          })),
        };
      } finally {
        lock.release();
      }
    },

    async send(mail: OutgoingMail) {
      const transport = nodemailer.createTransport({
        host: account.smtpHost ?? account.imapHost ?? "",
        port: account.smtpPort ?? 465,
        secure: (account.smtpPort ?? 465) === 465,
        auth: { user, pass: password },
      });
      const message = {
        from: { name: account.label, address: account.email },
        to: mail.to,
        cc: mail.cc,
        bcc: mail.bcc,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        inReplyTo: mail.inReplyTo,
        references: mail.references,
        attachments: mail.attachments,
      };
      await transport.sendMail(message);
      // Guarda una copia en "Enviados" (muchos servidores no lo hacen solos con SMTP).
      try {
        const sent = await folderPath("sent");
        if (sent) {
          const raw = await new MailComposer(message).compile().build();
          await (await connect()).append(sent, raw, ["\\Seen"]);
        }
      } catch {}
    },

    async setFlags(providerId, flags) {
      const { box, uid } = decodeId(providerId);
      const c = await connect();
      const lock = await c.getMailboxLock(box);
      try {
        if (flags.read !== undefined)
          await (flags.read ? c.messageFlagsAdd : c.messageFlagsRemove).call(c, String(uid), ["\\Seen"], { uid: true });
        if (flags.starred !== undefined)
          await (flags.starred ? c.messageFlagsAdd : c.messageFlagsRemove).call(c, String(uid), ["\\Flagged"], { uid: true });
      } finally {
        lock.release();
      }
    },

    async move(providerId, to) {
      const { box, uid } = decodeId(providerId);
      const dest = await folderPath(to);
      if (!dest || dest === box) return;
      const c = await connect();
      const lock = await c.getMailboxLock(box);
      try {
        await c.messageMove(String(uid), dest, { uid: true });
      } finally {
        lock.release();
      }
    },

    async attachment(providerId, attachmentId) {
      const { box, uid } = decodeId(providerId);
      const c = await connect();
      const lock = await c.getMailboxLock(box);
      try {
        const m = await c.fetchOne(String(uid), { source: true }, { uid: true });
        if (!m || !m.source) throw new Error("Mensaje no encontrado");
        const parsed = await simpleParser(m.source);
        const a = parsed.attachments[Number(attachmentId)];
        if (!a) throw new Error("Adjunto no encontrado");
        return { filename: a.filename ?? "adjunto", mimeType: a.contentType, content: a.content };
      } finally {
        lock.release();
      }
    },

    async close() {
      if (client) await client.logout().catch(() => {});
      client = null;
    },
  };
}

/** Comprueba que el IMAP y el SMTP aceptan las credenciales. */
export async function testImapAccount(account: MailAccount) {
  const p = imapProvider(account);
  try {
    await p.list({ folder: "inbox", limit: 1 });
  } finally {
    await p.close?.();
  }
  const t = nodemailer.createTransport({
    host: account.smtpHost ?? account.imapHost ?? "",
    port: account.smtpPort ?? 465,
    secure: (account.smtpPort ?? 465) === 465,
    auth: { user: account.username || account.email, pass: account.password ? open(account.password) : "" },
  });
  await t.verify();
}
