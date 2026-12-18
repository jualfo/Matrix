import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { MailAccount } from "@/db/schema";
import { gmailProvider } from "./gmail";
import { imapProvider } from "./imap";
import type { MailCounts, MailListOptions, MailProvider, MailSummary, OutgoingMail } from "./types";

export * from "./types";

export function providerFor(account: MailAccount): MailProvider {
  if (account.kind === "gmail") {
    if (!account.integrationId) throw new Error("Cuenta de Gmail sin conexión");
    return gmailProvider(account.id, account.integrationId);
  }
  return imapProvider(account);
}

export async function mailAccountsFor(userId: string) {
  return db().select().from(schema.mailAccounts).where(eq(schema.mailAccounts.ownerId, userId)).orderBy(asc(schema.mailAccounts.createdAt));
}

export async function mailAccount(userId: string, accountId: string) {
  const [acc] = await db()
    .select()
    .from(schema.mailAccounts)
    .where(and(eq(schema.mailAccounts.id, accountId), eq(schema.mailAccounts.ownerId, userId)))
    .limit(1);
  if (!acc) throw new Error("Cuenta de correo no encontrada");
  return acc;
}

/** Separa "<accountId>:<providerId>". */
export function splitMailId(id: string) {
  const i = id.indexOf(":");
  return { accountId: id.slice(0, i), providerId: id.slice(i + 1) };
}

export type UnifiedPage = {
  messages: MailSummary[];
  total: number;
  /** Cursor por cuenta para "cargar más". */
  cursors: Record<string, string>;
  errors: { accountId: string; label: string; message: string }[];
};

/** Bandeja unificada: pide a cada cuenta en paralelo y mezcla por fecha. */
export async function unifiedList(
  accounts: MailAccount[],
  opts: Omit<MailListOptions, "cursor" | "limit"> & { cursors?: Record<string, string>; limit?: number },
): Promise<UnifiedPage> {
  const limit = opts.limit ?? 25;
  const t0 = Date.now();
  const cursors: Record<string, string> = {};
  let total = 0;
  const errors: UnifiedPage["errors"] = [];
  const pages = await Promise.all(
    accounts.map(async (acc) => {
      if (opts.cursors && !(acc.id in opts.cursors)) return [];
      const p = providerFor(acc);
      try {
        const { cursors: _c, ...rest } = opts;
        void _c;
        const r = await p.list({ ...rest, cursor: opts.cursors?.[acc.id] ?? null, limit });
        if (r.cursor) cursors[acc.id] = r.cursor;
        total += r.total ?? r.messages.length;
        if (acc.lastError) await db().update(schema.mailAccounts).set({ lastError: null }).where(eq(schema.mailAccounts.id, acc.id));
        return r.messages;
      } catch (err) {
        const message = err instanceof Error ? err.message.slice(0, 280) : "Error";
        errors.push({ accountId: acc.id, label: acc.email, message });
        await db().update(schema.mailAccounts).set({ lastError: message }).where(eq(schema.mailAccounts.id, acc.id));
        return [];
      } finally {
        await p.close?.();
      }
    }),
  );
  const messages = pages.flat().sort((a, b) => b.date.localeCompare(a.date));
  const ms = Date.now() - t0;
  if (ms > 1500) console.warn(`[correo] lista lenta: ${ms} ms (${accounts.length} cuentas, ${messages.length} correos)`);
  return { messages, total, cursors, errors };
}

/** Envía desde una cuenta concreta o desde la predeterminada del usuario. */
export async function sendMail(userId: string, mail: OutgoingMail, accountId?: string) {
  const accounts = await mailAccountsFor(userId);
  const acc = accountId ? accounts.find((a) => a.id === accountId) : (accounts.find((a) => a.isDefault) ?? accounts[0]);
  if (!acc) throw new Error("Conecta una cuenta de correo en Correo › Cuentas para poder enviar.");
  const p = providerFor(acc);
  try {
    await p.send(mail);
  } finally {
    await p.close?.();
  }
  return acc;
}

export type UnifiedCounts = Omit<MailCounts, "labels"> & { labels: (MailCounts["labels"][number] & { accountId: string; email: string })[] };

/** Contadores de todas las cuentas sumados (barra lateral y pestañas). */
export async function unifiedCounts(accounts: MailAccount[]): Promise<UnifiedCounts> {
  const out: UnifiedCounts = { inboxUnread: 0, drafts: 0, spam: 0, folders: {}, tabs: {}, labels: [] };
  await Promise.all(
    accounts.map(async (acc) => {
      const p = providerFor(acc);
      try {
        const c = await p.counts();
        out.inboxUnread += c.inboxUnread;
        out.drafts += c.drafts;
        out.spam += c.spam;
        for (const [k, v] of Object.entries(c.folders)) out.folders[k as keyof typeof out.folders] = (out.folders[k as keyof typeof out.folders] ?? 0) + (v ?? 0);
        for (const [k, v] of Object.entries(c.tabs)) {
          const key = k as keyof typeof out.tabs;
          const cur = out.tabs[key] ?? { unread: 0 };
          out.tabs[key] = { unread: cur.unread + (v?.unread ?? 0), preview: cur.preview ?? v?.preview };
        }
        out.labels.push(...c.labels.map((l) => ({ ...l, accountId: acc.id, email: acc.email })));
      } catch {
        // Una cuenta con error no rompe los contadores de las demás.
      } finally {
        await p.close?.();
      }
    }),
  );
  return out;
}
