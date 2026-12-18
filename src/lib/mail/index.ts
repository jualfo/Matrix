import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { MailAccount } from "@/db/schema";
import { gmailProvider } from "./gmail";
import { imapProvider } from "./imap";
import type { MailFolder, MailProvider, MailSummary, OutgoingMail } from "./types";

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
  /** Cursor por cuenta para "cargar más". */
  cursors: Record<string, string>;
  errors: { accountId: string; label: string; message: string }[];
};

/** Bandeja unificada: pide a cada cuenta en paralelo y mezcla por fecha. */
export async function unifiedList(
  accounts: MailAccount[],
  opts: { folder: MailFolder; query?: string; cursors?: Record<string, string>; limit?: number },
): Promise<UnifiedPage> {
  const limit = opts.limit ?? 25;
  const cursors: Record<string, string> = {};
  const errors: UnifiedPage["errors"] = [];
  const pages = await Promise.all(
    accounts.map(async (acc) => {
      if (opts.cursors && !(acc.id in opts.cursors)) return [];
      const p = providerFor(acc);
      try {
        const r = await p.list({ folder: opts.folder, query: opts.query, cursor: opts.cursors?.[acc.id] ?? null, limit });
        if (r.cursor) cursors[acc.id] = r.cursor;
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
  return { messages, cursors, errors };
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
