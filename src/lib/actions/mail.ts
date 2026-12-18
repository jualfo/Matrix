"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { seal } from "@/lib/vault";
import { mailAccount, providerFor, sendMail, splitMailId } from "@/lib/mail";
import { testImapAccount } from "@/lib/mail/imap";
import { toActionError, type ActionState } from "./result";

const imapInput = z.object({
  label: z.string().trim().min(1).max(80),
  email: z.string().trim().email("Correo no válido").toLowerCase(),
  username: z.string().trim().max(255).optional().transform((v) => v || null),
  password: z.string().min(1, "Falta la contraseña"),
  imapHost: z.string().trim().min(3, "Falta el servidor IMAP"),
  imapPort: z.coerce.number().int().min(1).max(65535).default(993),
  smtpHost: z.string().trim().min(3, "Falta el servidor SMTP"),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(465),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3b82f6"),
});

export async function addImapAccount(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const input = imapInput.parse(Object.fromEntries(form));
    const d = db();
    const any = await d.select({ id: schema.mailAccounts.id }).from(schema.mailAccounts).where(eq(schema.mailAccounts.ownerId, user.id)).limit(1);
    const row = {
      id: newId(),
      ownerId: user.id,
      kind: "imap" as const,
      label: input.label,
      email: input.email,
      color: input.color,
      username: input.username,
      password: seal(input.password),
      imapHost: input.imapHost,
      imapPort: input.imapPort,
      smtpHost: input.smtpHost,
      smtpPort: input.smtpPort,
      isDefault: any.length === 0,
      integrationId: null,
      signature: null,
      lastError: null,
      createdAt: new Date(),
    };
    try {
      await testImapAccount(row);
    } catch (err) {
      return { error: `No se pudo conectar: ${err instanceof Error ? err.message : "error"}. Revisa servidor, puerto y contraseña.` };
    }
    await d.insert(schema.mailAccounts).values(row);
    await recordActivity({ actorId: user.id, verb: "mail.account_added", entityType: "settings", summary: `Conectó el correo ${input.email}` });
    revalidatePath("/correo", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateMailAccount(form: FormData) {
  const { user } = await authorize();
  const id = z.string().parse(form.get("id"));
  const acc = await mailAccount(user.id, id);
  const label = String(form.get("label") ?? acc.label).slice(0, 80);
  const signature = String(form.get("signature") ?? "").slice(0, 4000) || null;
  await db().update(schema.mailAccounts).set({ label, signature }).where(eq(schema.mailAccounts.id, acc.id));
  revalidatePath("/correo/cuentas");
}

export async function setDefaultMailAccount(form: FormData) {
  const { user } = await authorize();
  const id = z.string().parse(form.get("id"));
  await mailAccount(user.id, id);
  const d = db();
  await d.update(schema.mailAccounts).set({ isDefault: false }).where(eq(schema.mailAccounts.ownerId, user.id));
  await d.update(schema.mailAccounts).set({ isDefault: true }).where(eq(schema.mailAccounts.id, id));
  revalidatePath("/correo/cuentas");
}

export async function removeMailAccount(form: FormData) {
  const { user } = await authorize();
  const id = z.string().parse(form.get("id"));
  const acc = await mailAccount(user.id, id);
  await db()
    .delete(schema.mailAccounts)
    .where(and(eq(schema.mailAccounts.id, id), eq(schema.mailAccounts.ownerId, user.id)));
  await recordActivity({ actorId: user.id, verb: "mail.account_removed", entityType: "settings", summary: `Quitó el correo ${acc.email}` });
  revalidatePath("/correo", "layout");
}

async function withProvider<T>(userId: string, mailId: string, fn: (p: ReturnType<typeof providerFor>, providerId: string) => Promise<T>) {
  const { accountId, providerId } = splitMailId(mailId);
  const acc = await mailAccount(userId, accountId);
  const p = providerFor(acc);
  try {
    return await fn(p, providerId);
  } finally {
    await p.close?.();
  }
}

export async function setMailFlags(mailId: string, flags: { read?: boolean; starred?: boolean }) {
  const { user } = await authorize();
  await withProvider(user.id, mailId, (p, id) => p.setFlags(id, flags));
  revalidatePath("/correo");
}

export async function moveMail(mailId: string, to: "archive" | "trash" | "inbox", back = "/correo") {
  const { user } = await authorize();
  await withProvider(user.id, mailId, (p, id) => p.move(id, to));
  revalidatePath("/correo");
  redirect(back.startsWith("/") && !back.startsWith("//") ? back : "/correo");
}

const composeInput = z.object({
  accountId: z.string().min(1),
  to: z.string().trim().min(3, "¿A quién se lo envías?"),
  cc: z.string().trim().optional(),
  subject: z.string().trim().max(300).default(""),
  body: z.string().max(200_000).default(""),
  inReplyTo: z.string().optional(),
  references: z.string().optional(),
  threadId: z.string().optional(),
});

export async function sendComposed(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const input = composeInput.parse(Object.fromEntries(form));
    const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.reduce((n, f) => n + f.size, 0) > 20 * 1024 * 1024) return { error: "Los adjuntos pasan de 20 MB." };
    const acc = await mailAccount(user.id, input.accountId);
    const body = acc.signature ? `${input.body}\n\n--\n${acc.signature}` : input.body;
    await sendMail(
      user.id,
      {
        to: input.to,
        cc: input.cc || undefined,
        subject: input.subject || "(sin asunto)",
        text: body,
        html: `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">${escapeHtml(body)}</div>`,
        inReplyTo: input.inReplyTo || undefined,
        references: input.references || undefined,
        threadId: input.threadId || undefined,
        attachments: await Promise.all(files.map(async (f) => ({ filename: f.name, content: Buffer.from(await f.arrayBuffer()), contentType: f.type }))),
      },
      acc.id,
    );
    await recordActivity({ actorId: user.id, verb: "mail.sent", entityType: "settings", summary: `Envió «${input.subject || "(sin asunto)"}» a ${input.to}`.slice(0, 300) });
    revalidatePath("/correo");
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && !(err instanceof z.ZodError) && !("digest" in err)) return { error: err.message };
    return toActionError(err);
  }
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export type BulkMailAction = "read" | "unread" | "star" | "unstar" | "archive" | "trash" | "spam" | "inbox";

/** Acción sobre varios correos (de una o varias cuentas). */
export async function bulkMail(ids: string[], action: BulkMailAction): Promise<{ error?: string }> {
  const { user } = await authorize();
  const list = z.array(z.string().min(3)).max(100).parse(ids);
  const byAccount = new Map<string, string[]>();
  for (const id of list) {
    const { accountId, providerId } = splitMailId(id);
    byAccount.set(accountId, [...(byAccount.get(accountId) ?? []), providerId]);
  }
  try {
    for (const [accountId, pids] of byAccount) {
      const acc = await mailAccount(user.id, accountId);
      const p = providerFor(acc);
      try {
        for (const pid of pids) {
          if (action === "read" || action === "unread") await p.setFlags(pid, { read: action === "read" });
          else if (action === "star" || action === "unstar") await p.setFlags(pid, { starred: action === "star" });
          else await p.move(pid, action);
        }
      } finally {
        await p.close?.();
      }
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Error" };
  }
  revalidatePath("/correo", "layout");
  return {};
}
