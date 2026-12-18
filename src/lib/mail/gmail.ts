import "server-only";
import MailComposer from "nodemailer/lib/mail-composer";
import { googleAccessToken } from "@/lib/integrations";
import { parseAddress, type ListResult, type MailCategory, type MailCounts, type MailFolder, type MailFull, type MailProvider, type OutgoingMail } from "./types";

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

const CATEGORY_LABEL: Record<MailCategory, string> = {
  primary: "CATEGORY_PERSONAL",
  promotions: "CATEGORY_PROMOTIONS",
  social: "CATEGORY_SOCIAL",
  updates: "CATEGORY_UPDATES",
  forums: "CATEGORY_FORUMS",
};

const FOLDER_QUERY: Record<MailFolder, { labelIds?: string; q?: string; spamTrash?: boolean }> = {
  inbox: { labelIds: "INBOX" },
  starred: { labelIds: "STARRED" },
  snoozed: { q: "in:snoozed" },
  important: { labelIds: "IMPORTANT" },
  sent: { labelIds: "SENT" },
  drafts: { labelIds: "DRAFT" },
  all: { q: "-in:spam -in:trash" },
  spam: { labelIds: "SPAM", spamTrash: true },
  trash: { labelIds: "TRASH", spamTrash: true },
  archive: { q: "-in:inbox -in:sent -in:trash -in:spam -in:drafts" },
  cat_social: { labelIds: "CATEGORY_SOCIAL" },
  cat_updates: { labelIds: "CATEGORY_UPDATES" },
  cat_forums: { labelIds: "CATEGORY_FORUMS" },
  cat_promotions: { labelIds: "CATEGORY_PROMOTIONS" },
  cat_purchases: { q: "category:purchases" },
};

/** Ejecuta tareas con un máximo de peticiones simultáneas (cuota de Gmail). */
async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

/** Contadores en memoria 60 s por cuenta para no gastar cuota en cada clic. */
const countsCache = new Map<string, { at: number; value: MailCounts }>();
const labelNames = new Map<string, Map<string, { name: string; color?: string | null }>>();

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

  async function loadLabels(force = false) {
    if (labelNames.has(accountId) && !force) return;
    const r = await call<{ labels: { id: string; name: string; type: string; color?: { backgroundColor?: string } }[] }>(`/labels`).catch(() => ({ labels: [] }));
    labelNames.set(
      accountId,
      new Map(r.labels.filter((l) => l.type === "user").map((l) => [l.id, { name: l.name, color: l.color?.backgroundColor ?? null }])),
    );
  }

  function summary(m: GmailMessage) {
    const h = m.payload?.headers;
    const labels = m.labelIds ?? [];
    const hasAttachments = JSON.stringify(m.payload ?? {}).includes('"attachmentId"');
    const names = labelNames.get(accountId);
    const category = (Object.entries(CATEGORY_LABEL).find(([, l]) => labels.includes(l))?.[0] ?? (labels.includes("INBOX") ? "primary" : undefined)) as MailCategory | undefined;
    return {
      id: `${accountId}:${m.id}`,
      accountId,
      threadId: m.threadId,
      important: labels.includes("IMPORTANT"),
      category,
      labels: labels.filter((l) => l.startsWith("Label_")).map((l) => names?.get(l)?.name ?? "").filter(Boolean),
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
    async list({ folder, category, labelId, unreadOnly, query, cursor, limit }): Promise<ListResult> {
      await loadLabels();
      const f = FOLDER_QUERY[folder];
      const params = new URLSearchParams({ maxResults: String(limit) });
      const labels = labelId ? [labelId] : f.labelIds ? [f.labelIds] : [];
      for (const l of labels) params.append("labelIds", l);
      if (folder === "inbox" && category && !labelId) params.append("labelIds", CATEGORY_LABEL[category]);
      if (f.spamTrash) params.set("includeSpamTrash", "true");
      const q = [labelId ? undefined : f.q, unreadOnly ? "is:unread" : undefined, query].filter(Boolean).join(" ");
      if (q) params.set("q", q);
      if (cursor) params.set("pageToken", cursor);
      const list = await call<{ messages?: { id: string }[]; nextPageToken?: string; resultSizeEstimate?: number }>(`/messages?${params}`);
      const ids = list.messages ?? [];
      const messages = await pool(ids, 8, (m) =>
        call<GmailMessage>(`/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`),
      );
      return { messages: messages.map(summary), cursor: list.nextPageToken ?? null, total: list.resultSizeEstimate };
    },

    async counts(): Promise<MailCounts> {
      const hit = countsCache.get(accountId);
      if (hit && Date.now() - hit.at < 60_000) return hit.value;
      await loadLabels(true);
      const getLabel = (id: string) => call<{ messagesUnread?: number; messagesTotal?: number }>(`/labels/${id}`).catch(() => ({ messagesUnread: 0, messagesTotal: 0 }));
      const estimate = (q: string) =>
        call<{ resultSizeEstimate?: number; messages?: { id: string }[] }>(`/messages?maxResults=1&q=${encodeURIComponent(q)}`).catch(() => ({ resultSizeEstimate: 0, messages: [] }));
      const [drafts, spam, social, updates, forums, promotions] = await Promise.all(
        ["DRAFT", "SPAM", "CATEGORY_SOCIAL", "CATEGORY_UPDATES", "CATEGORY_FORUMS", "CATEGORY_PROMOTIONS"].map(getLabel),
      );
      const tabs: MailCounts["tabs"] = {};
      await Promise.all(
        (["primary", "promotions", "social", "updates", "forums"] as const).map(async (c) => {
          const r = await estimate(`in:inbox category:${c === "primary" ? "primary" : c} is:unread`);
          let preview: string | undefined;
          if (c !== "primary" && r.messages?.[0]) {
            const m = await call<GmailMessage>(`/messages/${r.messages[0].id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`).catch(() => null);
            if (m) preview = `${parseAddress(header(m.payload?.headers, "From")).name}: ${header(m.payload?.headers, "Subject")}`;
          }
          tabs[c] = { unread: r.resultSizeEstimate ?? 0, preview };
        }),
      );
      const userLabels = [...(labelNames.get(accountId) ?? new Map()).entries()];
      const labelCounts = await pool(userLabels, 6, async ([id, l]) => ({ id, name: l.name, color: l.color, unread: (await getLabel(id)).messagesUnread ?? 0 }));
      const value: MailCounts = {
        inboxUnread: tabs.primary?.unread ?? 0,
        drafts: drafts.messagesTotal ?? 0,
        spam: spam.messagesUnread ?? 0,
        folders: {
          cat_social: social.messagesUnread ?? 0,
          cat_updates: updates.messagesUnread ?? 0,
          cat_forums: forums.messagesUnread ?? 0,
          cat_promotions: promotions.messagesUnread ?? 0,
        },
        tabs,
        labels: labelCounts.sort((a, b) => a.name.localeCompare(b.name)),
      };
      countsCache.set(accountId, { at: Date.now(), value });
      return value;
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
      countsCache.delete(accountId);
    },

    async move(providerId, to) {
      countsCache.delete(accountId);
      if (to === "spam") return void (await call(`/messages/${providerId}/modify`, { method: "POST", body: JSON.stringify({ addLabelIds: ["SPAM"], removeLabelIds: ["INBOX"] }) }));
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
