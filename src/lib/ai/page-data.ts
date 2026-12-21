import "server-only";
import { asc, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { AI_PROVIDERS, type AiProvider } from "@/db/schema";
import { PROVIDERS, providerStatus } from "./runner";

export async function chatData(userId: string) {
  const prompts = await db()
    .select({ id: schema.aiPrompts.id, title: schema.aiPrompts.title, body: schema.aiPrompts.body })
    .from(schema.aiPrompts)
    .where(eq(schema.aiPrompts.userId, userId))
    .orderBy(asc(schema.aiPrompts.title));
  const projects = await db()
    .select({ id: schema.projects.id, name: schema.projects.name, status: schema.projects.status })
    .from(schema.projects)
    .where(ne(schema.projects.status, "archived"))
    .orderBy(asc(schema.projects.name));
  const providers = AI_PROVIDERS.map((id) => ({ id, label: PROVIDERS[id].label, color: PROVIDERS[id].color, models: PROVIDERS[id].models, connected: providerStatus(id).connected }));
  const first = (providers.find((p) => p.connected)?.id ?? "claude") as AiProvider;
  return { prompts, providers, first, projects: projects.map(({ id, name }) => ({ id, name })) };
}

export const SUGGESTIONS = [
  "¿Qué tengo pendiente hoy y qué debería priorizar?",
  "Resume el estado de mis proyectos y cuáles van atrasados",
  "¿Qué facturas tengo por cobrar y a quién debo escribirle?",
  "Redacta un correo cordial recordando un pago vencido",
];
