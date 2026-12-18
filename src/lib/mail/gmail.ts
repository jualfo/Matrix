import { gmailFilters } from "./search";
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

/**
 * Contadores por cuenta: frescos 60 s; hasta 10 min se sirve el valor anterior
 * al instante mientras se recalculan en segundo plano.
 */
const countsCache = new Map<string, { at: number; value: MailCounts }>();
const countsInflight = new Map<string, Promise<MailCounts>>();
/** Listas recientes (30 s) para que volver atrás o cambiar de pestaña sea instantáneo. */
const listCache = new Map<string, { at: number; value: ListResult }>();
const LIST_TTL = 30_000;

function invalidate(accountId: string) {
  // Los contadores se marcan como viejos (no se borran): se siguen mostrando al instante y se recalculan detrás.
  const c = countsCache.get(accountId);
  if (c) c.at = 0;
  for (const k of listCache.keys()) if (k.startsWith(`${accountId}|`)) listCache.delete(k);
}

/**
 * Varias peticiones GET a Gmail en una sola llamada HTTP (API batch).
 * Devuelve el JSON de cada respuesta en el mismo orden; null si esa parte falló.
 */
export async function gmailBatch<T>(token: string, paths: string[]): Promise<(T | null)[]> {
  if (!paths.length) return [];
  const boundary = `matrix_${Date.now().toString(36)}`;
  const body =
    paths.map((p, i) => `--${boundary}\r\nContent-Type: application/http\r\nContent-ID: <i${i}>\r\n\r\nGET /gmail/v1/users/me${p}\r\n\r\n`).join("") + `--${boundary}--`;
  const res = await fetch("https://gmail.googleapis.com/batch/gmail/v1", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/mixed; boundary=${boundary}` },
    body,
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Gmail batch ${res.status}`);
  const ct = res.headers.get("content-type") ?? "";
  const rb = /boundary=("?)([^";]+)\1/.exec(ct)?.[2];
  if (!rb) throw new Error("Gmail batch sin boundary");
  const out: (T | null)[] = new Array(paths.length).fill(null);
  for (const part of (await res.text()).split(`--${rb}`)) {
    const id = /Content-ID:\s*<response-i(\d+)>/i.exec(part)?.[1];
    if (id === undefined) continue;
    const status = Number(/HTTP\/1\.1 (\d{3})/.exec(part)?.[1] ?? 0);
    if (status !== 200) continue;
    const start = part.indexOf("{");
    const end = part.lastIndexOf("}");
    if (start < 0 || end < start) continue;
    try {
      out[Number(id)] = JSON.parse(part.slice(start, end + 1)) as T;
    } catch {}
  }
  return out;
}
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

  /** GETs en lotes de 50; lo que falle en el lote (p. ej. 429) se reintenta uno a uno. */
  async function many<T>(paths: string[]): Promise<(T | null)[]> {
    const out: (T | null)[] = [];
    for (let i = 0; i < paths.length; i += 50) {
      const chunk = paths.slice(i, i + 50);
      const token = await googleAccessToken(integrationId);
      const got = await gmailBatch<T>(token, chunk).catch(() => chunk.map(() => null));
      const missing = got.map((g, j) => (g ? -1 : j)).filter((j) => j >= 0);
      if (missing.length) {
        const retry = await pool(missing, 4, (j) => call<T>(chunk[j]).catch(() => null));
        missing.forEach((j, k) => (got[j] = retry[k]));
      }
      out.push(...got);
    }
    return out;
  }

  async function loadLabels(force = false) {
    if (labelNames.has(accountId) && !force) return;
    const r = await call<{ labels: { id: string; name: string; type: string; color?: { backgroundColor?: string } }[] }>(`/labels`).catch(() => ({ labels: [] }));
    labelNames.set(
      accountId,
      new Map(r.labels.filter((l) => l.type === "user").map((l) => [l.id, { name: l.name, color: l.color?.backgroundColor ?? null }])),
    );
  }

  async function computeCounts(): Promise<MailCounts> {
    await loadLabels(true);
    type Label = { messagesUnread?: number; messagesTotal?: number };
    type Est = { resultSizeEstimate?: number; messages?: { id: string }[] };
    // Los contadores exactos salen de las etiquetas; la búsqueda solo da el primer correo de cada pestaña (vista previa).
    const system = ["DRAFT", "SPAM", "CATEGORY_SOCIAL", "CATEGORY_UPDATES", "CATEGORY_FORUMS", "CATEGORY_PROMOTIONS", "INBOX", "CATEGORY_PERSONAL"];
    const cats = ["primary", "promotions", "social", "updates", "forums"] as const;
    const userLabels = [...(labelNames.get(accountId) ?? new Map()).entries()];
    // Una sola llamada HTTP para etiquetas del sistema, estimaciones por pestaña y etiquetas propias.
    const res = await many<Label & Est>([
      ...system.map((id) => `/labels/${id}`),
      ...cats.map((c) => `/messages?maxResults=1&q=${encodeURIComponent(`in:inbox category:${c} is:unread`)}`),
      ...userLabels.map(([id]) => `/labels/${id}`),
    ]);
    const [drafts, spam, social, updates, forums, promotions, inbox, personal] = res.slice(0, system.length).map((r) => r ?? {});
    const tabUnread: Record<(typeof cats)[number], number> = {
      primary: personal.messagesUnread ?? 0,
      promotions: promotions.messagesUnread ?? 0,
      social: social.messagesUnread ?? 0,
      updates: updates.messagesUnread ?? 0,
      forums: forums.messagesUnread ?? 0,
    };
    const est = res.slice(system.length, system.length + cats.length).map((r) => r ?? {});
    const labelRes = res.slice(system.length + cats.length);
    const firstIds = cats.map((c, i) => (c !== "primary" ? est[i].messages?.[0]?.id : undefined));
    const previews = await many<GmailMessage>(firstIds.filter((x): x is string => !!x).map((id) => `/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`));
    const tabs: MailCounts["tabs"] = {};
    let k = 0;
    cats.forEach((c, i) => {
      let preview: string | undefined;
      if (firstIds[i]) {
        const m = previews[k++];
        if (m) preview = `${parseAddress(header(m.payload?.headers, "From")).name}: ${header(m.payload?.headers, "Subject")}`;
      }
      tabs[c] = { unread: tabUnread[c], preview };
    });
    const value: MailCounts = {
      inboxUnread: inbox.messagesUnread ?? 0,
      drafts: drafts.messagesTotal ?? 0,
      spam: spam.messagesUnread ?? 0,
      folders: {
        cat_social: social.messagesUnread ?? 0,
        cat_updates: updates.messagesUnread ?? 0,
        cat_forums: forums.messagesUnread ?? 0,
        cat_promotions: promotions.messagesUnread ?? 0,
      },
      tabs,
      labels: userLabels
        .map(([id, l], i) => ({ id, name: l.name, color: l.color, unread: labelRes[i]?.messagesUnread ?? 0 }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
    countsCache.set(accountId, { at: Date.now(), value });
    return value;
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
    async list({ folder, category, labelId, unreadOnly, query, filters, cursor, limit }): Promise<ListResult> {
      await loadLabels();
      const f = FOLDER_QUERY[folder];
      const params = new URLSearchParams({ maxResults: String(limit) });
      const labels = labelId ? [labelId] : f.labelIds ? [f.labelIds] : [];
      for (const l of labels) params.append("labelIds", l);
      if (folder === "inbox" && category && !labelId) params.append("labelIds", CATEGORY_LABEL[category]);
      if (f.spamTrash) params.set("includeSpamTrash", "true");
      const q = [labelId ? undefined : f.q, unreadOnly ? "is:unread" : undefined, gmailFilters(filters), query].filter(Boolean).join(" ");
      if (q) params.set("q", q);
      if (cursor) params.set("pageToken", cursor);
      const cacheKey = `${accountId}|${params}`;
      const hit = listCache.get(cacheKey);
      if (hit && Date.now() - hit.at < LIST_TTL) return hit.value;
      const list = await call<{ messages?: { id: string }[]; nextPageToken?: string; resultSizeEstimate?: number }>(`/messages?${params}`);
      const ids = list.messages ?? [];
      const messages = await many<GmailMessage>(ids.map((m) => `/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`));
      const value: ListResult = { messages: messages.filter((m): m is GmailMessage => !!m).map(summary), cursor: list.nextPageToken ?? null, total: list.resultSizeEstimate };
      listCache.set(cacheKey, { at: Date.now(), value });
      if (listCache.size > 200) listCache.delete(listCache.keys().next().value!);
      return value;
    },

    async counts(): Promise<MailCounts> {
      const hit = countsCache.get(accountId);
      const age = hit ? Date.now() - hit.at : Infinity;
      if (hit && age < 60_000) return hit.value;
      let job = countsInflight.get(accountId);
      if (!job) {
        job = computeCounts().finally(() => countsInflight.delete(accountId));
        countsInflight.set(accountId, job);
      }
      // Valor anterior al instante; el nuevo queda listo para el siguiente clic.
      if (hit && age < 600_000) {
        job.catch(() => {});
        return hit.value;
      }
      return job;
    },

    async get(providerId, includeImages = false): Promise<MailFull> {
      const m = await call<GmailMessage>(`/messages/${providerId}?format=full`);
      const h = m.payload?.headers;
      let html: string | null = null;
      let text: string | null = null;
      const attachments: MailFull["attachments"] = [];
      const linked: { cid: string; mime: string; attachment: string; size: number }[] = [];
      const inline = new Map<string, string>();
      const walk = (p?: Part) => {
        if (!p) return;
        const cid = header(p.headers, "Content-ID")?.replace(/^<|>$/g, "");
        if (includeImages && cid && /^image\/(png|jpeg|gif|webp|avif)$/i.test(p.mimeType) && p.body) {
          if (p.body.data) inline.set(cid, `data:${p.mimeType};base64,${b64(p.body.data).toString("base64")}`);
          else if (p.body.attachmentId) linked.push({ cid, mime: p.mimeType, attachment: p.body.attachmentId, size: p.body.size });
        }
        if (p.filename && p.body?.attachmentId) {
          attachments.push({ id: p.body.attachmentId, filename: p.filename, size: p.body.size, mimeType: p.mimeType });
        } else if (p.mimeType === "text/html" && p.body?.data && html === null) html = b64(p.body.data).toString("utf8");
        else if (p.mimeType === "text/plain" && p.body?.data && text === null) text = b64(p.body.data).toString("utf8");
        p.parts?.forEach(walk);
      };
      walk(m.payload);
      let markup = html as string | null;
      let budget = 8 * 1024 * 1024;
      await Promise.all(linked.filter(({ cid }) => markup?.includes("cid:" + cid)).slice(0, 16).map(async ({ cid, mime, attachment, size }) => {
        if (size > budget) return;
        budget -= size;
        try {
          const part = await call<{ data: string }>(`/messages/${providerId}/attachments/${attachment}`);
          inline.set(cid, `data:${mime};base64,${b64(part.data).toString("base64")}`);
        } catch { /* Una imagen no disponible no debe impedir leer el mensaje. */ }
      }));
      if (markup && inline.size) {
        let remaining = 12 * 1024 * 1024;
        markup = markup.replace(/cid:([^"'<>\s)]+)/gi, (url, cid) => {
          const data = inline.get(cid);
          if (!data || data.length > remaining) return url;
          remaining -= data.length;
          return data;
        });
      }
      return {
        ...summary(m),
        cc: header(h, "Cc"),
        replyTo: header(h, "Reply-To"),
        messageId: header(h, "Message-ID") || header(h, "Message-Id"),
        references: header(h, "References"),
        html: markup,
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
      invalidate(accountId);
    },

    async setFlags(providerId, flags) {
      const add: string[] = [];
      const remove: string[] = [];
      if (flags.read !== undefined) (flags.read ? remove : add).push("UNREAD");
      if (flags.starred !== undefined) (flags.starred ? add : remove).push("STARRED");
      await call(`/messages/${providerId}/modify`, { method: "POST", body: JSON.stringify({ addLabelIds: add, removeLabelIds: remove }) });
      invalidate(accountId);
    },

    async move(providerId, to) {
      invalidate(accountId);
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
