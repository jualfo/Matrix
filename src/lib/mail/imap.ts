import { imapFilters } from "./search";
import { imapThread } from "./threads";
import "server-only";
import { ImapFlow, type FetchMessageObject, type ListResponse } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import type { MailAccount } from "@/db/schema";
import { open } from "@/lib/vault";
import { guessCategory, type ListResult, type MailCategory, type MailCounts, type MailFolder, type MailFull, type MailProvider, type MailSummary, type OutgoingMail } from "./types";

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

  /** Carpeta IMAP para cada carpeta de Matrix. Las de categoría se sacan de la bandeja con heurísticas. */
  async function folderPath(folder: MailFolder): Promise<string | null> {
    const c = await connect();
    boxes ??= await c.list();
    if (["inbox", "starred", "important", "cat_social", "cat_updates", "cat_forums", "cat_promotions", "cat_purchases"].includes(folder)) return "INBOX";
    const use: Record<string, string> = { sent: "\\Sent", trash: "\\Trash", archive: "\\Archive", drafts: "\\Drafts", spam: "\\Junk", all: "\\All" };
    const special = boxes.find((b) => b.specialUse === use[folder]);
    if (special) return special.path;
    const byName: Record<string, RegExp> = {
      sent: /^(inbox\.)?(sent|enviados|sent items|sent messages)$/i,
      trash: /^(inbox\.)?(trash|papelera|deleted|deleted items)$/i,
      archive: /^(inbox\.)?(archive|archivo)$/i,
      drafts: /^(inbox\.)?(drafts|borradores)$/i,
      spam: /^(inbox\.)?(spam|junk|correo no deseado)$/i,
    };
    if (folder === "all") return "INBOX";
    return boxes.find((b) => byName[folder]?.test(b.path) || byName[folder]?.test(b.name))?.path ?? null;
  }

  const CAT_FOLDER: Partial<Record<MailFolder, MailCategory>> = { cat_social: "social", cat_updates: "updates", cat_forums: "forums", cat_promotions: "promotions" };

  function toSummary(box: string, m: FetchMessageObject): MailSummary {
    const from = m.envelope?.from?.[0];
    const flags = m.flags ?? new Set<string>();
    return {
      id: `${account.id}:${encodeId(box, m.uid)}`,
      accountId: account.id,
      threadId: imapThread(m.headers?.toString(), m.envelope?.inReplyTo, m.envelope?.messageId),
      from: { name: from?.name || from?.address || "", address: (from?.address ?? "").toLowerCase() },
      to: (m.envelope?.to ?? []).map((a) => a.address).join(", "),
      subject: m.envelope?.subject || "(sin asunto)",
      snippet: "",
      date: (m.internalDate instanceof Date ? m.internalDate : new Date(m.envelope?.date ?? Date.now())).toISOString(),
      unread: !flags.has("\\Seen"),
      starred: flags.has("\\Flagged"),
      hasAttachments: JSON.stringify(m.bodyStructure ?? {}).includes('"disposition":"attachment"'),
      category: m.headers ? categoryFromHeaders(m.headers, from?.address ?? "") : undefined,
    };
  }

  return {
    async list({ folder, category, unreadOnly, query, filters, cursor, limit }): Promise<ListResult> {
      if (folder === "snoozed") return { messages: [], cursor: null, total: 0 };
      const c = await connect();
      const box = await folderPath(folder);
      if (!box) return { messages: [], cursor: null, total: 0 };
      const wanted = folder === "inbox" ? category : CAT_FOLDER[folder];
      const lock = await c.getMailboxLock(box);
      try {
        const criteria: Record<string, unknown> = imapFilters(filters);
        if (unreadOnly) criteria.seen = false;
        if (folder === "starred" || folder === "important") criteria.flagged = true;
        if (query) criteria.or = [{ subject: query }, { from: query }, { to: query }, { body: query }];
        const found = (await c.search(Object.keys(criteria).length ? criteria : { all: true }, { uid: true })) || [];
        const uids = found.sort((a, b) => b - a);
        let start = cursor ? uids.findIndex((u) => u < Number(cursor)) : 0;
        if (start < 0) return { messages: [], cursor: null, total: uids.length };
        const messages: MailSummary[] = [];
        let lastScanned = 0;
        // Con categoría se revisan las cabeceras por lotes hasta llenar la página (máx. 400 correos).
        const scanLimit = wanted ? 400 : limit;
        while (messages.length < limit && start < uids.length && lastScanned < scanLimit) {
          const batch = uids.slice(start, start + (wanted ? 60 : limit));
          start += batch.length;
          lastScanned += batch.length;
          for await (const m of c.fetch(
            batch,
            { uid: true, envelope: true, flags: true, internalDate: true, bodyStructure: true, headers: ["references", "list-unsubscribe", "list-id", "precedence", "auto-submitted"] },
            { uid: true },
          )) {
            const sum = toSummary(box, m);
            if (!wanted || (sum.category ?? "primary") === wanted) messages.push(sum);
          }
        }
        messages.sort((a, b) => b.date.localeCompare(a.date));
        const page = messages.slice(0, limit);
        const lastUid = uids[start - 1];
        return { messages: page, cursor: start < uids.length ? String(lastUid) : null, total: wanted ? undefined : uids.length };
      } finally {
        lock.release();
      }
    },

    async counts(): Promise<MailCounts> {
      const c = await connect();
      const status = async (f: MailFolder, what: "unseen" | "messages") => {
        const path = await folderPath(f);
        if (!path) return 0;
        try {
          const st = await c.status(path, { unseen: true, messages: true });
          if (!st) return 0;
          return (what === "unseen" ? st.unseen : st.messages) ?? 0;
        } catch {
          return 0;
        }
      };
      const [inboxUnread, drafts, spam] = await Promise.all([status("inbox", "unseen"), status("drafts", "messages"), status("spam", "messages")]);
      return { inboxUnread, drafts, spam, folders: {}, tabs: { primary: { unread: inboxUnread } }, labels: [] };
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

function categoryFromHeaders(raw: Buffer, from: string): MailCategory {
  const text = raw.toString("utf8").toLowerCase();
  const get = (name: string) => text.match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1] ?? null;
  return guessCategory({
    from,
    listUnsubscribe: text.includes("list-unsubscribe:"),
    listId: get("list-id"),
    precedence: get("precedence"),
    autoSubmitted: get("auto-submitted"),
  });
}
