export type MailFolder = "inbox" | "unread" | "starred" | "sent" | "archive" | "trash";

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
  hasAttachments: boolean;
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

export type ListResult = { messages: MailSummary[]; cursor: string | null };

export interface MailProvider {
  list(opts: { folder: MailFolder; query?: string; cursor?: string | null; limit: number }): Promise<ListResult>;
  get(providerId: string): Promise<MailFull>;
  send(mail: OutgoingMail): Promise<void>;
  setFlags(providerId: string, flags: { read?: boolean; starred?: boolean }): Promise<void>;
  move(providerId: string, to: "archive" | "trash" | "inbox"): Promise<void>;
  attachment(providerId: string, attachmentId: string): Promise<{ filename: string; mimeType: string; content: Buffer }>;
  close?(): Promise<void>;
}

export function parseAddress(raw: string): { name: string; address: string } {
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || m[2], address: m[2].trim().toLowerCase() };
  return { name: raw.trim(), address: raw.trim().toLowerCase() };
}
