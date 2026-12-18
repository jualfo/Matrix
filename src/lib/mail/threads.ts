import type { MailSummary } from "./types";

export function imapThread(headers?: string, parent?: string, messageId?: string) {
  const references = headers?.replace(/\r?\n[ \t]+/g, " ").match(/^references:[ \t]*([^\r\n]*)/im)?.[1];
  return references?.match(/<[^<>\s]+>/)?.[0] ?? (parent || messageId || undefined);
}

export function conversations(rows: MailSummary[]) {
  const groups = new Map<string, MailSummary[]>();
  for (const row of rows) {
    const key = JSON.stringify([row.accountId, row.threadId || null, row.threadId ? null : row.id]);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.values()];
}
