"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize, authorizeStepUp, AuthError } from "@/lib/auth";
import { recordActivity, } from "@/lib/activity";
import { requestMeta } from "@/lib/auth/session";
import { newId, newToken, sha256Hex } from "@/lib/crypto";
import { seal } from "@/lib/vault";
import { env } from "@/lib/env";
import { MONITOR_KINDS } from "@/db/schema";
import { checkDomain, runMonitor } from "@/lib/infra/runner";
import { toActionError, type ActionState } from "./result";

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const tags = z.string().optional().transform((v) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10));

const serverInput = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(120),
  provider: opt(80),
  host: z.string().trim().min(3, "Falta el host o IP").max(255),
  port: z.coerce.number().int().min(1).max(65535).default(22),
  username: z.string().trim().min(1).max(80).default("root"),
  authMethod: z.enum(["password", "key"]).default("key"),
  os: opt(80),
  panelUrl: opt(300),
  notes: opt(4000),
  tags,
  /** Solo al crear/cambiar: contraseña o llave privada, se guarda en el Vault. */
  credential: z.string().max(20000).optional(),
});

export async function saveServer(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id = String(form.get("id") ?? "");
  try {
    const { user } = await authorize("infra.manage");
    const input = serverInput.parse(Object.fromEntries(form));
    const d = db();
    let vaultItemId: string | undefined;
    if (input.credential?.trim()) {
      vaultItemId = newId();
      await d.insert(schema.vaultItems).values({
        id: vaultItemId,
        ownerId: user.id,
        kind: input.authMethod === "key" ? "ssh_key" : "server",
        name: `${input.name} · ${input.username}`,
        username: `${input.username}@${input.host}`,
        url: `ssh://${input.host}:${input.port}`,
        secret: seal(input.credential.trim() + (input.authMethod === "key" ? "\n" : "")),
        tags: ["servidor"],
      });
    }
    const { credential: _c, ...data } = input;
    void _c;
    if (id) {
      await d.update(schema.servers).set({ ...data, ...(vaultItemId ? { vaultItemId } : {}) }).where(eq(schema.servers.id, id));
    } else {
      id = newId();
      await d.insert(schema.servers).values({ id, ...data, vaultItemId: vaultItemId ?? null });
      // Monitor básico del puerto SSH.
      await d.insert(schema.monitors).values({ id: newId(), name: `${input.name} · SSH`, kind: "tcp", target: `${input.host}:${input.port}`, serverId: id, intervalSec: 300 });
    }
    await recordActivity({ actorId: user.id, verb: "server.saved", entityType: "security", entityId: id, summary: `Guardó el servidor ${input.name}` });
  } catch (err) {
    return toActionError(err);
  }
  revalidatePath("/infra", "layout");
  redirect(`/infra/servidores/${id}`);
}

export async function deleteServer(form: FormData) {
  const { user } = await authorizeStepUp("infra.manage");
  const id = z.string().parse(form.get("id"));
  const d = db();
  const [srv] = await d.select().from(schema.servers).where(eq(schema.servers.id, id)).limit(1);
  if (!srv) return;
  await d.delete(schema.monitors).where(eq(schema.monitors.serverId, id));
  await d.delete(schema.servers).where(eq(schema.servers.id, id));
  await recordActivity({ actorId: user.id, verb: "server.deleted", entityType: "security", entityId: id, summary: `Eliminó el servidor ${srv.name} (la credencial sigue en el Vault)` });
  revalidatePath("/infra", "layout");
  redirect("/infra/servidores");
}

const domainInput = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, ""))
    .pipe(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, "Dominio no válido")),
  registrar: opt(80),
  expiresAt: z.string().optional().transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
  projectId: opt(26),
  serverId: opt(26),
  notes: opt(4000),
  monitor: z.string().optional(),
});

export async function saveDomain(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id = String(form.get("id") ?? "");
  try {
    const { user } = await authorize("infra.manage");
    const { monitor, ...parsed } = domainInput.parse(Object.fromEntries(form));
    const d = db();
    // Si es un subdominio de un dominio que ya está en Matrix, queda colgado de él.
    const all = await d.select({ id: schema.domains.id, name: schema.domains.name }).from(schema.domains);
    const parent = all.filter((x) => x.id !== id && parsed.name.endsWith(`.${x.name}`)).sort((a, b) => b.name.length - a.name.length)[0];
    const input = { ...parsed, parentId: parent?.id ?? null };
    if (id) await d.update(schema.domains).set(input).where(eq(schema.domains.id, id));
    else {
      id = newId();
      await d.insert(schema.domains).values({ id, ...input });
      if (monitor === "on") {
        await d.insert(schema.monitors).values({ id: newId(), name: input.name, kind: "http", target: `https://${input.name}`, projectId: input.projectId, serverId: input.serverId, intervalSec: 300 });
      }
    }
    await checkDomain(id).catch(() => {});
    await recordActivity({ actorId: user.id, verb: "domain.saved", entityType: "project", projectId: input.projectId, entityId: id, summary: `Guardó el dominio ${input.name}` });
  } catch (err) {
    return toActionError(err);
  }
  revalidatePath("/infra", "layout");
  redirect(`/infra/dominios/${id}`);
}

export async function recheckDomain(form: FormData) {
  await authorize("infra.view");
  const id = z.string().parse(form.get("id"));
  await checkDomain(id);
  revalidatePath(`/infra/dominios/${id}`);
}

export async function deleteDomain(form: FormData) {
  const { user } = await authorize("infra.manage");
  const id = z.string().parse(form.get("id"));
  const [dom] = await db().select().from(schema.domains).where(eq(schema.domains.id, id)).limit(1);
  await db().delete(schema.domains).where(eq(schema.domains.id, id));
  await recordActivity({ actorId: user.id, verb: "domain.deleted", entityType: "project", entityId: id, summary: `Quitó el dominio ${dom?.name}` });
  revalidatePath("/infra", "layout");
  redirect("/infra/dominios");
}

/** Asigna al proyecto un dominio que ya está en Matrix. */
export async function linkDomainToProject(form: FormData) {
  const { user } = await authorize("infra.manage");
  const { domainId, projectId } = z.object({ domainId: z.string().min(1), projectId: z.string().min(1) }).parse(Object.fromEntries(form));
  const [dom] = await db().select().from(schema.domains).where(eq(schema.domains.id, domainId)).limit(1);
  if (!dom) return;
  await db().update(schema.domains).set({ projectId }).where(eq(schema.domains.id, domainId));
  await recordActivity({ actorId: user.id, verb: "domain.linked", entityType: "project", projectId, entityId: domainId, summary: `Vinculó ${dom.name} al proyecto` });
  revalidatePath("/proyectos", "layout");
  revalidatePath("/infra", "layout");
  const [p] = await db().select({ slug: schema.projects.slug }).from(schema.projects).where(eq(schema.projects.id, projectId)).limit(1);
  redirect(p ? `/proyectos/${p.slug}/infra` : `/infra/dominios/${domainId}`);
}

const subInput = z.object({
  parentId: z.string().min(1, "Elige el dominio"),
  label: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.string().regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/, "Subdominio no válido (letras, números y guiones)")),
  projectId: opt(26),
  serverId: opt(26),
  dns: z.string().optional(),
  monitor: z.string().optional(),
});

/** Crea un subdominio de un dominio registrado y, si se pide, su registro A en GoDaddy. */
export async function createSubdomain(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id = "";
  try {
    const { user } = await authorize("infra.manage");
    const input = subInput.parse(Object.fromEntries(form));
    const d = db();
    const [parent] = await d.select().from(schema.domains).where(eq(schema.domains.id, input.parentId)).limit(1);
    if (!parent) return { error: "Ese dominio ya no está en Matrix." };
    const root = parent.parentId ? (await d.select().from(schema.domains).where(eq(schema.domains.id, parent.parentId)).limit(1))[0] ?? parent : parent;
    const name = `${input.label}.${parent.name}`;
    const [dup] = await d.select({ id: schema.domains.id }).from(schema.domains).where(eq(schema.domains.name, name)).limit(1);
    if (dup) return { error: `${name} ya está en Matrix.` };
    let dnsNote = "";
    if (input.dns === "on") {
      const [srv] = input.serverId ? await d.select().from(schema.servers).where(eq(schema.servers.id, input.serverId)).limit(1) : [];
      if (!srv || !/^\d+\.\d+\.\d+\.\d+$/.test(srv.host)) return { error: "Para crear el registro DNS elige un servidor con IP." };
      const { listRecords, replaceSet, cleanRecord } = await import("@/lib/dns/godaddy");
      const { pushHistory } = await import("@/lib/dns/history");
      const rel = name.slice(0, -(root.name.length + 1));
      const current = await listRecords(root.name);
      if (current.some((r) => r.name === rel && r.type === "CNAME")) return { error: `${name} ya tiene un CNAME en GoDaddy; edítalo desde la zona DNS.` };
      const same = current.filter((r) => r.type === "A" && r.name === rel);
      if (!same.some((r) => r.data === srv.host)) {
        await pushHistory(root.id, { at: new Date().toISOString(), by: user.name ?? user.email, action: `Añadió A ${rel} (subdominio)`, records: current });
        await replaceSet(root.name, "A", rel, [{ data: srv.host, ttl: 3600 }].map((r) => cleanRecord({ type: "A", name: rel, ...r })));
        dnsNote = ` y su registro A → ${srv.host}`;
      }
    }
    id = newId();
    await d.insert(schema.domains).values({ id, name, parentId: root.id, registrar: root.registrar, expiresAt: root.expiresAt, projectId: input.projectId, serverId: input.serverId });
    if (input.monitor === "on")
      await d.insert(schema.monitors).values({ id: newId(), name, kind: "http", target: `https://${name}`, projectId: input.projectId, serverId: input.serverId, intervalSec: 300 });
    await recordActivity({ actorId: user.id, verb: "domain.saved", entityType: "project", projectId: input.projectId, entityId: id, summary: `Creó el subdominio ${name}${dnsNote}` });
  } catch (err) {
    if (err instanceof Error && err.constructor.name === "DnsError") return { error: err.message };
    return toActionError(err);
  }
  await checkDomain(id).catch(() => {});
  revalidatePath("/infra", "layout");
  revalidatePath("/proyectos", "layout");
  redirect(`/infra/dominios/${id}`);
}

const monitorInput = z.object({
  name: z.string().trim().min(1).max(120),
  kind: z.enum(MONITOR_KINDS),
  target: z.string().trim().min(3).max(500),
  intervalSec: z.coerce.number().int().min(60).max(86400).default(300),
  expectStatus: z.coerce.number().int().min(100).max(599).optional().or(z.literal("").transform(() => undefined)),
  keyword: opt(120),
  projectId: opt(26),
  serverId: opt(26),
});

export async function saveMonitor(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id = String(form.get("id") ?? "");
  try {
    const { user } = await authorize("infra.manage");
    const input = monitorInput.parse(Object.fromEntries(form));
    if (input.kind === "http" && !/^https?:\/\//.test(input.target)) return { error: "La URL debe empezar por https://" };
    const data = { ...input, expectStatus: input.expectStatus ?? null };
    const d = db();
    if (id) await d.update(schema.monitors).set(data).where(eq(schema.monitors.id, id));
    else {
      id = newId();
      await d.insert(schema.monitors).values({ id, ...data });
    }
    const [m] = await d.select().from(schema.monitors).where(eq(schema.monitors.id, id)).limit(1);
    if (m) await runMonitor(m);
    await recordActivity({ actorId: user.id, verb: "monitor.saved", entityType: "project", projectId: input.projectId, summary: `Guardó el monitor ${input.name}` });
  } catch (err) {
    return toActionError(err);
  }
  revalidatePath("/infra", "layout");
  redirect(`/infra/monitores/${id}`);
}

export async function toggleMonitor(form: FormData) {
  await authorize("infra.manage");
  const id = z.string().parse(form.get("id"));
  const [m] = await db().select().from(schema.monitors).where(eq(schema.monitors.id, id)).limit(1);
  if (!m) return;
  await db().update(schema.monitors).set({ enabled: !m.enabled }).where(eq(schema.monitors.id, id));
  revalidatePath("/infra", "layout");
}

export async function checkMonitorNow(form: FormData) {
  await authorize("infra.view");
  const id = z.string().parse(form.get("id"));
  const [m] = await db().select().from(schema.monitors).where(eq(schema.monitors.id, id)).limit(1);
  if (m) await runMonitor(m);
  revalidatePath(`/infra/monitores/${id}`);
}

export async function deleteMonitor(form: FormData) {
  await authorize("infra.manage");
  const id = z.string().parse(form.get("id"));
  await db().delete(schema.monitorChecks).where(eq(schema.monitorChecks.monitorId, id));
  await db().delete(schema.monitors).where(eq(schema.monitors.id, id));
  revalidatePath("/infra", "layout");
  redirect("/infra/monitores");
}

export async function markAlertsRead(form: FormData) {
  await authorize();
  const id = form.get("id");
  const d = db();
  if (id) await d.update(schema.alerts).set({ readAt: form.get("read") === "false" ? null : new Date() }).where(eq(schema.alerts.id, Number(id)));
  else await d.update(schema.alerts).set({ readAt: new Date() }).where(isNull(schema.alerts.readAt));
  revalidatePath("/", "layout");
}

export type TicketResult = { url: string; ticket: string } | { stepUp: true } | { error: string };

/**
 * Pide un ticket de un solo uso (válido 60 s) para abrir la terminal de un servidor.
 * Exige 2FA reciente. El servicio de terminal lo canjea y registra la sesión.
 */
export async function openTerminal(serverId: string): Promise<TicketResult> {
  try {
    const { user } = await authorizeStepUp("infra.terminal");
    const [srv] = await db().select().from(schema.servers).where(eq(schema.servers.id, serverId)).limit(1);
    if (!srv) return { error: "Servidor no encontrado." };
    if (!srv.vaultItemId) return { error: "Este servidor no tiene credencial guardada. Edítalo y añade la contraseña o la llave." };
    const url = env().TERMINAL_WS_URL;
    if (!url) return { error: "Falta TERMINAL_WS_URL: el servicio de terminal no está configurado." };
    const ticket = newToken() + newToken();
    const { ip } = await requestMeta();
    await db()
      .insert(schema.terminalSessions)
      .values({ id: newId(), userId: user.id, serverId, ticketHash: sha256Hex(ticket), ticketExpiresAt: new Date(Date.now() + 60_000), ip });
    await recordActivity({ actorId: user.id, verb: "terminal.opened", entityType: "security", entityId: serverId, summary: `Abrió la terminal de ${srv.name}` });
    return { url, ticket };
  } catch (err) {
    if (err instanceof AuthError && err.code === "step_up") return { stepUp: true };
    if (err instanceof AuthError) return { error: err.message };
    throw err;
  }
}
