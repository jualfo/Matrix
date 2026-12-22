"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { ROLES, type Role } from "@/db/schema";
import { toActionError, type ActionState } from "./result";
import { brandedEmail } from "@/lib/mail/branded";

const assignable = z.enum(ROLES).refine((r) => r !== "owner", "Solo puede haber un Owner");

export async function inviteMember(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("users.manage");
    const input = z.object({ email: z.string().trim().toLowerCase().email("Correo no válido"), role: assignable, notify: z.string().optional() }).parse(Object.fromEntries(form));
    const d = db();
    const [exists] = await d.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, input.email)).limit(1);
    if (exists) return { error: "Esa persona ya tiene cuenta." };
    await d
      .insert(schema.invitations)
      .values({ id: newId(), email: input.email, role: input.role, invitedBy: user.id })
      .onDuplicateKeyUpdate({ set: { role: input.role, acceptedAt: null } });
    if (input.notify === "on") {
      await sendMail(user.id, { to: input.email, subject: `${user.name} te invitó a Matrix`, ...(await inviteMail(user.name, input.email)) });
    }
    await recordActivity({ actorId: user.id, verb: "team.invited", entityType: "security", summary: `Invitó a ${input.email} como ${input.role}` });
    revalidatePath("/equipo", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

// ─── Versión del bloque de Arc «Team members» ─────────────────────
type TeamResult = { error?: string };
const fail = (err: unknown): TeamResult => ({ error: toActionError(err)?.error ?? "No se pudo completar" });

function inviteMail(inviter: string, email: string) {
  return brandedEmail({
    preheader: `${inviter} te dio acceso a Matrix.`,
    eyebrow: "Invitación",
    illustration: "equipo",
    title: `${inviter} te invitó a Matrix`,
    blocks: [
      { kind: "p", text: `Hola, **${inviter}** te dio acceso a Matrix. Entra con la cuenta de Google o GitHub de este correo (**${email}**).` },
      { kind: "button", label: "Entrar a Matrix", href: `${env().APP_URL}/login` },
      { kind: "note", text: "La primera vez tendrás que activar la verificación en dos pasos." },
    ],
  });
}

/** Invita a varios correos a la vez y les envía el enlace. Devuelve las invitaciones tal como las pinta el bloque. */
export async function inviteMembers(emails: string[], role: string): Promise<TeamResult & { invites?: { id: string; email: string; role: Role; sent: string }[] }> {
  try {
    const { user } = await authorize("users.manage");
    const input = z.object({ emails: z.array(z.string().trim().toLowerCase().email("Correo no válido")).min(1).max(50), role: assignable }).parse({ emails, role });
    const d = db();
    const taken = await d.select({ email: schema.users.email }).from(schema.users).where(inArray(schema.users.email, input.emails));
    if (taken.length) return { error: `${taken[0].email} ya tiene cuenta` };
    const out: { id: string; email: string; role: Role; sent: string }[] = [];
    for (const email of input.emails) {
      const [prev] = await d.select({ id: schema.invitations.id }).from(schema.invitations).where(eq(schema.invitations.email, email)).limit(1);
      const id = prev?.id ?? newId();
      await d.insert(schema.invitations).values({ id, email, role: input.role, invitedBy: user.id }).onDuplicateKeyUpdate({ set: { role: input.role, acceptedAt: null } });
      await sendMail(user.id, { to: email, subject: `${user.name} te invitó a Matrix`, ...(await inviteMail(user.name, email)) }).catch(() => {});
      out.push({ id, email, role: input.role, sent: "Invitada ahora" });
    }
    await recordActivity({ actorId: user.id, verb: "team.invited", entityType: "security", summary: `Invitó a ${input.emails.join(", ")} como ${input.role}` });
    revalidatePath("/equipo", "layout");
    return { invites: out };
  } catch (err) {
    return fail(err);
  }
}

export async function resendInvitation(id: string): Promise<TeamResult> {
  try {
    const { user } = await authorize("users.manage");
    const [inv] = await db().select().from(schema.invitations).where(and(eq(schema.invitations.id, z.string().parse(id)), isNull(schema.invitations.acceptedAt))).limit(1);
    if (!inv) return { error: "Esa invitación ya no está pendiente" };
    await sendMail(user.id, { to: inv.email, subject: `${user.name} te invitó a Matrix`, ...(await inviteMail(user.name, inv.email)) });
    await recordActivity({ actorId: user.id, verb: "team.invite_resent", entityType: "security", summary: `Reenvió la invitación a ${inv.email}` });
    return {};
  } catch (err) {
    return fail(err);
  }
}

const withForm = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

export async function revokeInvitationById(id: string): Promise<TeamResult> {
  try {
    await revokeInvitation(withForm({ id }));
    return {};
  } catch (err) {
    return fail(err);
  }
}

export async function changeMemberRole(id: string, role: string): Promise<TeamResult> {
  try {
    await changeRole(withForm({ id, role }));
    return {};
  } catch (err) {
    return fail(err);
  }
}

export async function removeMemberById(id: string): Promise<TeamResult> {
  try {
    await removeMember(withForm({ id }));
    return {};
  } catch (err) {
    return fail(err);
  }
}

export async function revokeInvitation(form: FormData) {
  const { user } = await authorize("users.manage");
  const id = z.string().parse(form.get("id"));
  const [inv] = await db().select().from(schema.invitations).where(eq(schema.invitations.id, id)).limit(1);
  await db().delete(schema.invitations).where(eq(schema.invitations.id, id));
  await recordActivity({ actorId: user.id, verb: "team.invite_revoked", entityType: "security", summary: `Retiró la invitación de ${inv?.email}` });
  revalidatePath("/equipo", "layout");
}

/** Revoca las llaves de API activas de un usuario. Devuelve cuántas. */
async function revokeKeysOf(userId: string) {
  const d = db();
  const live = await d.select({ id: schema.apiKeys.id }).from(schema.apiKeys).where(and(eq(schema.apiKeys.userId, userId), isNull(schema.apiKeys.revokedAt)));
  if (live.length) await d.update(schema.apiKeys).set({ revokedAt: new Date() }).where(inArray(schema.apiKeys.id, live.map((k) => k.id)));
  return live.length;
}

export async function changeRole(form: FormData) {
  const { user } = await authorize("users.manage");
  const { id, role } = z.object({ id: z.string(), role: assignable }).parse(Object.fromEntries(form));
  if (id === user.id) return;
  const d = db();
  const [target] = await d.select().from(schema.users).where(and(eq(schema.users.id, id), ne(schema.users.role, "owner"))).limit(1);
  if (!target) return;
  await d.update(schema.users).set({ role }).where(eq(schema.users.id, id));
  // Las llaves de API son solo para Owner y Admin: con otro rol dejan de servir.
  const revoked = role === "admin" ? 0 : await revokeKeysOf(id);
  await recordActivity({ actorId: user.id, verb: "team.role", entityType: "security", summary: `Cambió el rol de ${target.email} a ${role}${revoked ? ` y revocó ${revoked} llave${revoked === 1 ? "" : "s"} de API` : ""}` });
  revalidatePath("/equipo");
}

/** Quita el acceso: borra sesiones, revoca sus llaves de API y borra cuentas vinculadas e invitación. Su historial se conserva. */
export async function removeMember(form: FormData) {
  const { user } = await authorize("users.manage");
  const id = z.string().parse(form.get("id"));
  if (id === user.id) return;
  const d = db();
  const [target] = await d.select().from(schema.users).where(and(eq(schema.users.id, id), ne(schema.users.role, "owner"))).limit(1);
  if (!target) return;
  await d.delete(schema.sessions).where(eq(schema.sessions.userId, id));
  await revokeKeysOf(id);
  await d.delete(schema.oauthAccounts).where(eq(schema.oauthAccounts.userId, id));
  await d.delete(schema.integrations).where(eq(schema.integrations.userId, id));
  await d.delete(schema.projectMembers).where(eq(schema.projectMembers.userId, id));
  await d.delete(schema.invitations).where(eq(schema.invitations.email, target.email));
  await d.update(schema.users).set({ role: "viewer", totpEnabled: false, totpKey: null, email: `removed+${id}@matrix.invalid` }).where(eq(schema.users.id, id));
  await recordActivity({ actorId: user.id, verb: "team.removed", entityType: "security", summary: `Quitó el acceso a ${target.email}` });
  revalidatePath("/equipo");
}

export async function addProjectMember(form: FormData) {
  const { user } = await authorize("projects.edit");
  const input = z.object({ projectId: z.string(), userId: z.string(), role: z.string().trim().min(1).max(60).default("Colaborador") }).parse(Object.fromEntries(form));
  await db().insert(schema.projectMembers).values(input).onDuplicateKeyUpdate({ set: { role: input.role } });
  await recordActivity({ actorId: user.id, verb: "project.member", entityType: "project", projectId: input.projectId, summary: `Añadió a un miembro al proyecto (${input.role})` });
  revalidatePath("/proyectos", "layout");
}

export async function removeProjectMember(form: FormData) {
  await authorize("projects.edit");
  const { projectId, userId } = z.object({ projectId: z.string(), userId: z.string() }).parse(Object.fromEntries(form));
  await db().delete(schema.projectMembers).where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, userId)));
  revalidatePath("/proyectos", "layout");
}
