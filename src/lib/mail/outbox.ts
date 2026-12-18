import "server-only";
import { and, eq, like, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { newId } from "@/lib/crypto";
import { open, seal } from "@/lib/vault";
import { sendMail } from "@/lib/mail";
import type { OutgoingMail } from "./types";
import { scheduledTime, packMail, unpackMail } from "./scheduling";

const t = schema.settings;
const owner = (userId: string) => and(eq(t.scope, "user"), eq(t.ownerId, userId));
const match = (userId: string, key: string) => and(owner(userId), eq(t.key, key));

export async function enqueue(userId: string, accountId: string, mail: OutgoingMail, iso: string) {
  const key = `outbox.pending.${scheduledTime(iso)}.${newId()}`;
  const value = { summary: seal(JSON.stringify({ to: mail.to, subject: mail.subject })), payload: seal(packMail(accountId, mail)) };
  await db().insert(t).values({ scope: "user", ownerId: userId, key, value });
}

export async function outbox(userId: string) {
  const rows = await db().select({ key: t.key, summary: sql<string>`json_unquote(json_extract(${t.value}, '$.summary'))` })
    .from(t).where(and(owner(userId), like(t.key, "outbox.%"))).orderBy(t.key);
  return rows.map(({ key, summary }) => {
    const [, status, time] = key.split(".");
    const { to, subject } = JSON.parse(open(summary)) as { to: string; subject: string };
    return { key, status, time: Number(time), to, subject };
  });
}

export async function cancelQueued(userId: string, key: string) {
  if (!/^outbox\.(pending|failed)\.\d{13}\.[a-z0-9]{26}$/.test(key)) return;
  await db().delete(t).where(match(userId, key));
}

export async function deliverDue() {
  const due = await db().select({ key: t.key, ownerId: t.ownerId }).from(t)
    .where(and(eq(t.scope, "user"), like(t.key, "outbox.pending.%"), lt(t.key, `outbox.pending.${Date.now() + 1}.`)))
    .orderBy(t.key).limit(10);
  let sent = 0;
  for (const { key, ownerId } of due) {
    // La transición atómica evita duplicados entre ticks y respeta las cancelaciones.
    const sending = key.replace(".pending.", ".sending.");
    const [claim] = await db().update(t).set({ key: sending }).where(match(ownerId, key));
    if (!claim.affectedRows) continue;
    try {
      const [row] = await db().select().from(t).where(match(ownerId, sending));
      const { accountId, mail } = unpackMail(open((row.value as { payload: string }).payload));
      await sendMail(ownerId, mail, accountId);
      await db().delete(t).where(match(ownerId, sending));
      sent++;
    } catch {
      await db().update(t).set({ key: key.replace(".pending.", ".failed.") }).where(match(ownerId, sending));
    }
  }
  return { sent };
}
