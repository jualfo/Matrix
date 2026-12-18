"use server";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { ROLES } from "@/db/schema";
import { toActionError, type ActionState } from "./result";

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
      await sendMail(user.id, {
        to: input.email,
        subject: `${user.name} te invitó a Matrix`,
        text: `Hola,\n\n${user.name} te dio acceso a Matrix.\nEntra con tu cuenta de Google o GitHub de este correo (${input.email}):\n${env().APP_URL}/login\n\nLa primera vez tendrás que activar la verificación en dos pasos.`,
      }).catch(() => {});
    }
    await recordActivity({ actorId: user.id, verb: "team.invited", entityType: "security", summary: `Invitó a ${input.email} como ${input.role}` });
    revalidatePath("/equipo", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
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

export async function changeRole(form: FormData) {
  const { user } = await authorize("users.manage");
  const { id, role } = z.object({ id: z.string(), role: assignable }).parse(Object.fromEntries(form));
  if (id === user.id) return;
  const d = db();
  const [target] = await d.select().from(schema.users).where(and(eq(schema.users.id, id), ne(schema.users.role, "owner"))).limit(1);
  if (!target) return;
  await d.update(schema.users).set({ role }).where(eq(schema.users.id, id));
  await recordActivity({ actorId: user.id, verb: "team.role", entityType: "security", summary: `Cambió el rol de ${target.email} a ${role}` });
  revalidatePath("/equipo");
}

/** Quita el acceso: borra sesiones, cuentas vinculadas e invitación. Su historial se conserva. */
export async function removeMember(form: FormData) {
  const { user } = await authorize("users.manage");
  const id = z.string().parse(form.get("id"));
  if (id === user.id) return;
  const d = db();
  const [target] = await d.select().from(schema.users).where(and(eq(schema.users.id, id), ne(schema.users.role, "owner"))).limit(1);
  if (!target) return;
  await d.delete(schema.sessions).where(eq(schema.sessions.userId, id));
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
