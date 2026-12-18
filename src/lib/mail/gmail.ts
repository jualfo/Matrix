import "server-only";
import MailComposer from "nodemailer/lib/mail-composer";
import { googleAccessToken } from "@/lib/integrations";
import { parseAddress, type ListResult, type MailFolder, type MailFull, type MailProvider, type OutgoingMail } from "./types";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

type Header = { name: string; value: string };
type Part = {
  partId?: string;
  mimeType: string;
  filename?: string;
  headers?: Header[];
  body?: { size: number; data?: string; attachmentId?: string };
  parts?: Part[];
};
type GmailMessage = {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: Part;
};

const FOLDER_QUERY: Record<MailFolder, { labelIds?: string; q?: string }> = {
  inbox: { labelIds: "INBOX" },
  unread: { labelIds: "INBOX", q: "is:unread" },
  starred: { labelIds: "STARRED" },
  sent: { labelIds: "SENT" },
  archive: { q: "-in:inbox -in:sent -in:trash -in:spam -in:drafts" },
  trash: { labelIds: "TRASH" },
};

const header = (h: Header[] | undefined, name: string) => h?.find((x) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";
const b64 = (data: string) => Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64");

export function gmailProvider(accountId: string, integrationId: string): MailProvider {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const token = await googleAccessToken(integrationId);
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Gmail ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return (res.status === 204 ? undefined : await res.json()) as T;
  }

  function summary(m: GmailMessage) {
    const h = m.payload?.headers;
    const labels = m.labelIds ?? [];
    const hasAttachments = JSON.stringify(m.payload ?? {}).includes('"attachmentId"');
    return {
      id: `${accountId}:${m.id}`,
      accountId,
      threadId: m.threadId,
      from: parseAddress(header(h, "From")),
      to: header(h, "To"),
      subject: header(h, "Subject") || "(sin asunto)",
      snippet: decodeEntities(m.snippet ?? ""),
      date: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
      unread: labels.includes("UNREAD"),
      starred: labels.includes("STARRED"),
      hasAttachments,
    };
  }

  return {
    async list({ folder, query, cursor, limit }): Promise<ListResult> {
      const f = FOLDER_QUERY[folder];
      const params = new URLSearchParams({ maxResults: String(limit) });
      if (f.labelIds) params.set("labelIds", f.labelIds);
      const q = [f.q, query].filter(Boolean).join(" ");
      if (q) params.set("q", q);
      if (cursor) params.set("pageToken", cursor);
      const list = await call<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${params}`);
      const ids = list.messages ?? [];
      const messages = await Promise.all(
        ids.map((m) =>
          call<GmailMessage>(`/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`),
        ),
      );
      return { messages: messages.map(summary), cursor: list.nextPageToken ?? null };
    },

    async get(providerId): Promise<MailFull> {
      const m = await call<GmailMessage>(`/messages/${providerId}?format=full`);
      const h = m.payload?.headers;
      let html: string | null = null;
      let text: string | null = null;
      const attachments: MailFull["attachments"] = [];
      const walk = (p?: Part) => {
        if (!p) return;
        if (p.filename && p.body?.attachmentId) {
          attachments.push({ id: p.body.attachmentId, filename: p.filename, size: p.body.size, mimeType: p.mimeType });
        } else if (p.mimeType === "text/html" && p.body?.data && html === null) html = b64(p.body.data).toString("utf8");
        else if (p.mimeType === "text/plain" && p.body?.data && text === null) text = b64(p.body.data).toString("utf8");
        p.parts?.forEach(walk);
      };
      walk(m.payload);
      return {
        ...summary(m),
        cc: header(h, "Cc"),
        replyTo: header(h, "Reply-To"),
        messageId: header(h, "Message-ID") || header(h, "Message-Id"),
        references: header(h, "References"),
        html,
        text,
        attachments,
      };
    },

    async send(mail: OutgoingMail) {
      const raw = await new MailComposer({
        to: mail.to,
        cc: mail.cc,
        bcc: mail.bcc,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        inReplyTo: mail.inReplyTo,
        references: mail.references,
        attachments: mail.attachments,
      })
        .compile()
        .build();
      await call(`/messages/send`, {
        method: "POST",
        body: JSON.stringify({ raw: raw.toString("base64url"), threadId: mail.threadId }),
      });
    },

    async setFlags(providerId, flags) {
      const add: string[] = [];
      const remove: string[] = [];
      if (flags.read !== undefined) (flags.read ? remove : add).push("UNREAD");
      if (flags.starred !== undefined) (flags.starred ? add : remove).push("STARRED");
      await call(`/messages/${providerId}/modify`, { method: "POST", body: JSON.stringify({ addLabelIds: add, removeLabelIds: remove }) });
    },

    async move(providerId, to) {
      if (to === "trash") return void (await call(`/messages/${providerId}/trash`, { method: "POST" }));
      const body = to === "archive" ? { removeLabelIds: ["INBOX"] } : { addLabelIds: ["INBOX"] };
      if (to === "inbox") await call(`/messages/${providerId}/untrash`, { method: "POST" }).catch(() => {});
      await call(`/messages/${providerId}/modify`, { method: "POST", body: JSON.stringify(body) });
    },

    async attachment(providerId, attachmentId) {
      const full = await this.get(providerId);
      const meta = full.attachments.find((a) => a.id === attachmentId);
      const data = await call<{ data: string }>(`/messages/${providerId}/attachments/${attachmentId}`);
      return { filename: meta?.filename ?? "adjunto", mimeType: meta?.mimeType ?? "application/octet-stream", content: b64(data.data) };
    },
  };
}

function decodeEntities(s: string) {
  return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
