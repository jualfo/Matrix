import "server-only";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { getBillingSettings } from "@/lib/billing/settings";
import { todayLocal } from "@/lib/dates";
import { listTemplates } from "./documents";

/** Lo que necesita el asistente: plantillas activas, clientes, proyectos y los datos del proveedor. */
export async function wizardData(templateIdKeep?: string | null) {
  const d = db();
  const [all, clients, projects, s] = await Promise.all([
    listTemplates(true),
    d.select({ id: schema.clients.id, name: schema.clients.name, rnc: schema.clients.rnc, kind: schema.clients.kind, address: schema.clients.address, email: schema.clients.email, phone: schema.clients.phone, contactName: schema.clients.contactName, currency: schema.clients.currency }).from(schema.clients).orderBy(asc(schema.clients.name)),
    d.select({ id: schema.projects.id, name: schema.projects.name, domain: schema.projects.domain, description: schema.projects.description, clientId: schema.projects.clientId, status: schema.projects.status }).from(schema.projects).orderBy(asc(schema.projects.name)),
    getBillingSettings(),
  ]);
  return {
    templates: all.filter((t) => t.active || t.id === templateIdKeep).map((t) => ({ id: t.id, name: t.name, description: t.description, body: t.body, fields: t.fields })),
    clients,
    projects: projects.filter((p) => p.status !== "archived"),
    provider: { razonSocial: s.razonSocial, rnc: s.rnc, direccion: s.direccion, correo: s.correo, telefono: s.telefono },
    today: todayLocal(),
  };
}
