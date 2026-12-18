/** Carpetas como en Gmail. Las de categoría (social, notificaciones…) muestran todo lo de esa categoría. */
export type MailFolder =
  | "inbox"
  | "starred"
  | "snoozed"
  | "important"
  | "sent"
  | "drafts"
  | "all"
  | "spam"
  | "trash"
  | "archive"
  | "cat_social"
  | "cat_updates"
  | "cat_forums"
  | "cat_promotions"
  | "cat_purchases";

/** Pestañas de la bandeja de entrada (categorías de Gmail). */
export type MailCategory = "primary" | "promotions" | "social" | "updates" | "forums";
export const MAIL_CATEGORIES: MailCategory[] = ["primary", "promotions", "social", "updates", "forums"];

export type MailListOptions = {
  folder: MailFolder;
  category?: MailCategory;
  /** Etiqueta propia de Gmail (id). */
  labelId?: string;
  unreadOnly?: boolean;
  query?: string;
  filters?: import("./search").MailFilters;
  cursor?: string | null;
  limit: number;
};

export type MailLabel = { id: string; name: string; unread: number; color?: string | null };

export type MailCounts = {
  /** No leídos en Principal (lo que Gmail muestra junto a «Recibidos»). */
  inboxUnread: number;
  drafts: number;
  spam: number;
  /** No leídos por carpeta de categoría. */
  folders: Partial<Record<MailFolder, number>>;
  /** No leídos en la bandeja por pestaña, con el último remitente nuevo. */
  tabs: Partial<Record<MailCategory, { unread: number; preview?: string }>>;
  labels: MailLabel[];
};

export type MailSummary = {
  /** `${accountId}:${providerId}` */
  id: string;
  accountId: string;
  threadId?: string;
  from: { name: string; address: string };
  to: string;
  subject: string;
  snippet: string;
  date: string; // ISO
  unread: boolean;
  starred: boolean;
  important?: boolean;
  hasAttachments: boolean;
  category?: MailCategory;
  /** Nombres de etiquetas propias para mostrar como chips. */
  labels?: string[];
};

export type MailAttachment = { id: string; filename: string; size: number; mimeType: string };

export type MailFull = MailSummary & {
  cc: string;
  replyTo: string;
  messageId: string;
  references: string;
  html: string | null;
  text: string | null;
  attachments: MailAttachment[];
};

export type OutgoingMail = {
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  text: string;
  html?: string;
  inReplyTo?: string;
  references?: string;
  threadId?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
};

export type ListResult = { messages: MailSummary[]; cursor: string | null; total?: number };

export interface MailProvider {
  list(opts: MailListOptions): Promise<ListResult>;
  counts(): Promise<MailCounts>;
  get(providerId: string, includeImages?: boolean): Promise<MailFull>;
  send(mail: OutgoingMail): Promise<void>;
  setFlags(providerId: string, flags: { read?: boolean; starred?: boolean }): Promise<void>;
  move(providerId: string, to: "archive" | "trash" | "inbox" | "spam"): Promise<void>;
  attachment(providerId: string, attachmentId: string): Promise<{ filename: string; mimeType: string; content: Buffer }>;
  close?(): Promise<void>;
}

export function parseAddress(raw: string): { name: string; address: string } {
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || m[2], address: m[2].trim().toLowerCase() };
  return { name: raw.trim(), address: raw.trim().toLowerCase() };
}

/** Clasifica un correo sin categorías de Gmail (IMAP) por sus cabeceras. */
export function guessCategory(h: { from: string; listUnsubscribe?: boolean; listId?: string | null; precedence?: string | null; autoSubmitted?: string | null }): MailCategory {
  const from = h.from.toLowerCase();
  if (/(facebookmail|instagram|linkedin|twitter|x\.com|tiktok|pinterest|youtube|whatsapp|threads)\./.test(from)) return "social";
  if (h.listId && /(groups\.|googlegroups|discourse|forum|mailman|lists\.)/.test(h.listId.toLowerCase())) return "forums";
  if (/(no-?reply|notifica|notification|alert|aviso|security|info@.*bank|soporte@|support@)/.test(from) || (h.autoSubmitted && h.autoSubmitted !== "no"))
    return "updates";
  if (h.listUnsubscribe || /bulk|list/.test((h.precedence ?? "").toLowerCase())) return "promotions";
  return "primary";
}
