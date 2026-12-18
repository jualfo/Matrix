"use server";
import { revalidatePath } from "next/cache";
import { isIPv4, isIPv6 } from "node:net";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { checkDomain } from "@/lib/infra/runner";
import { DNS_TYPES, DnsError, cleanRecord, listGodaddyDomains, listRecords, recordKey, removeGodaddyCreds, replaceSet, saveGodaddyCreds, type DnsRecord, type DnsType } from "@/lib/dns/godaddy";
import { dnsHistory, pushHistory } from "@/lib/dns/history";
import { toActionError, type ActionState } from "./result";

export type DnsState = (ActionState & { info?: string }) | undefined;

const fail = (err: unknown): DnsState => (err instanceof DnsError ? { error: err.message } : toActionError(err));

export async function connectGodaddy(_prev: DnsState, form: FormData): Promise<DnsState> {
  try {
    const { user } = await authorize("infra.manage");
    const { key, secret } = z
      .object({ key: z.string().trim().min(10, "Pega el token"), secret: z.string().trim().optional() })
      .parse(Object.fromEntries(form));
    const list = await saveGodaddyCreds(key, secret || null);
    await recordActivity({ actorId: user.id, verb: "dns.provider_connected", entityType: "settings", summary: "Conectó GoDaddy para gestionar DNS" });
    revalidatePath("/infra/dominios", "layout");
    return { ok: true, info: `Conectado. GoDaddy tiene ${list.length} dominios activos en tu cuenta.` };
  } catch (err) {
    return fail(err);
  }
}

export async function disconnectGodaddy() {
  const { user } = await authorize("infra.manage");
  await removeGodaddyCreds();
  await recordActivity({ actorId: user.id, verb: "dns.provider_removed", entityType: "settings", summary: "Desconectó GoDaddy" });
  revalidatePath("/infra/dominios", "layout");
}

/** Añade a Matrix los dominios de GoDaddy que falten y los asocia al servidor al que apuntan. */
export async function importGodaddyDomains(): Promise<DnsState> {
  try {
    const { user } = await authorize("infra.manage");
    const d = db();
    const [remote, existing, servers] = await Promise.all([listGodaddyDomains(), d.select({ name: schema.domains.name }).from(schema.domains), d.select().from(schema.servers)]);
    const have = new Set(existing.map((x) => x.name));
    let added = 0;
    for (const r of remote) {
      if (have.has(r.domain)) continue;
      let serverId: string | null = null;
      try {
        const recs = await listRecords(r.domain);
        const a = recs.find((x) => x.type === "A" && x.name === "@")?.data;
        serverId = servers.find((s) => s.host === a)?.id ?? null;
      } catch {}
      const id = newId();
      await d.insert(schema.domains).values({ id, name: r.domain, registrar: "GoDaddy", expiresAt: r.expires ? r.expires.slice(0, 10) : null, serverId });
      await checkDomain(id).catch(() => {});
      added++;
    }
    await recordActivity({ actorId: user.id, verb: "dns.imported", entityType: "settings", summary: `Importó ${added} dominios de GoDaddy` });
    revalidatePath("/infra", "layout");
    return { ok: true, info: added ? `Importados ${added} dominios.` : "Ya estaban todos en Matrix." };
  } catch (err) {
    return fail(err);
  }
}

async function domainOf(id: string) {
  const [d] = await db().select().from(schema.domains).where(eq(schema.domains.id, id)).limit(1);
  if (!d) throw new DnsError("Dominio no encontrado.");
  return d;
}

const editable = (r: DnsRecord) => (DNS_TYPES as readonly string[]).includes(r.type);

const recordInput = z
  .object({
    domainId: z.string().min(1),
    original: z.string().optional(),
    type: z.enum(DNS_TYPES),
    name: z
      .string()
      .trim()
      .toLowerCase()
      .transform((v) => v || "@")
      .refine((v) => v === "@" || /^(\*\.)?[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*$/.test(v), "Nombre no válido (usa @ para el dominio raíz)"),
    data: z.string().trim().min(1, "Falta el valor").max(1024),
    ttl: z.coerce.number().int().min(600).max(604800).default(3600),
    priority: z.coerce.number().int().min(0).max(65535).optional(),
  })
  .superRefine((r, ctx) => {
    if (r.type === "A" && !isIPv4(r.data)) ctx.addIssue({ code: "custom", message: "Un registro A necesita una IPv4", path: ["data"] });
    if (r.type === "AAAA" && !isIPv6(r.data)) ctx.addIssue({ code: "custom", message: "Un registro AAAA necesita una IPv6", path: ["data"] });
    if (r.type === "CNAME" && r.name === "@") ctx.addIssue({ code: "custom", message: "El dominio raíz no puede ser CNAME; usa un registro A", path: ["name"] });
    if ((r.type === "CNAME" || r.type === "MX") && /\s/.test(r.data)) ctx.addIssue({ code: "custom", message: "El destino no puede tener espacios", path: ["data"] });
  });

export async function saveDnsRecord(_prev: DnsState, form: FormData): Promise<DnsState> {
  try {
    const { user } = await authorize("infra.manage");
    const input = recordInput.parse(Object.fromEntries(form));
    const dom = await domainOf(input.domainId);
    const current = await listRecords(dom.name);
    const data = input.type === "CNAME" || input.type === "MX" ? input.data.replace(/\.$/, "") : input.data;
    const next: DnsRecord = { type: input.type, name: input.name, data, ttl: input.ttl, priority: input.priority };
    const orig = input.original ? current.find((r) => recordKey(r) === input.original) : undefined;
    if (input.original && !orig) return { error: "Ese registro cambió en GoDaddy mientras lo editabas. Recarga la página." };
    if (!orig && current.some((r) => recordKey(r) === recordKey(next))) return { error: "Ese registro ya existe." };
    if (input.type === "CNAME" && current.some((r) => r.name === input.name && r.type !== "CNAME" && recordKey(r) !== input.original))
      return { error: `«${input.name}» ya tiene otros registros; un CNAME no puede convivir con ellos.` };
    await pushHistory(dom.id, { at: new Date().toISOString(), by: user.name ?? user.email, action: orig ? `Editó ${orig.type} ${orig.name}` : `Añadió ${next.type} ${next.name}`, records: current });
    // Conjunto nuevo del tipo+nombre de destino.
    const target = current.filter((r) => r.type === next.type && r.name === next.name && recordKey(r) !== input.original);
    await replaceSet(dom.name, input.type, next.name, [...target, next].map(cleanRecord));
    // Si se cambió el tipo o el nombre, se quita del conjunto original.
    if (orig && (orig.type !== next.type || orig.name !== next.name) && editable(orig)) {
      const rest = current.filter((r) => r.type === orig.type && r.name === orig.name && recordKey(r) !== input.original);
      await replaceSet(dom.name, orig.type as DnsType, orig.name, rest.map(cleanRecord));
    }
    await recordActivity({
      actorId: user.id,
      verb: "dns.record_saved",
      entityType: "project",
      entityId: dom.id,
      projectId: dom.projectId,
      summary: orig ? `DNS ${dom.name}: ${orig.type} ${orig.name} → ${next.type} ${next.name} ${data}` : `DNS ${dom.name}: añadió ${next.type} ${next.name} ${data}`,
    });
    revalidatePath(`/infra/dominios/${dom.id}`);
    return { ok: true, info: "Guardado en GoDaddy. Puede tardar unos minutos en propagarse." };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteDnsRecord(_prev: DnsState, form: FormData): Promise<DnsState> {
  try {
    const { user } = await authorize("infra.manage");
    const { domainId, key } = z.object({ domainId: z.string(), key: z.string() }).parse(Object.fromEntries(form));
    const dom = await domainOf(domainId);
    const current = await listRecords(dom.name);
    const rec = current.find((r) => recordKey(r) === key);
    if (!rec) return { error: "Ese registro ya no existe." };
    if (!editable(rec)) return { error: `Los registros ${rec.type} los gestiona GoDaddy.` };
    await pushHistory(dom.id, { at: new Date().toISOString(), by: user.name ?? user.email, action: `Borró ${rec.type} ${rec.name}`, records: current });
    const rest = current.filter((r) => r.type === rec.type && r.name === rec.name && recordKey(r) !== key);
    await replaceSet(dom.name, rec.type as DnsType, rec.name, rest.map(cleanRecord));
    await recordActivity({ actorId: user.id, verb: "dns.record_deleted", entityType: "project", entityId: dom.id, projectId: dom.projectId, summary: `DNS ${dom.name}: borró ${rec.type} ${rec.name} ${rec.data}` });
    revalidatePath(`/infra/dominios/${dom.id}`);
    return { ok: true, info: "Registro borrado." };
  } catch (err) {
    return fail(err);
  }
}

/** Vuelve la zona al estado de una copia del historial (solo los tipos editables). */
export async function restoreDnsBackup(_prev: DnsState, form: FormData): Promise<DnsState> {
  try {
    const { user } = await authorize("infra.manage");
    const { domainId, index } = z.object({ domainId: z.string(), index: z.coerce.number().int().min(0) }).parse(Object.fromEntries(form));
    const dom = await domainOf(domainId);
    const hist = await dnsHistory(domainId);
    const snap = hist[index];
    if (!snap) return { error: "Esa copia ya no existe." };
    const current = await listRecords(dom.name);
    const sets = new Set([...current, ...snap.records].filter(editable).map((r) => `${r.type}|${r.name}`));
    await pushHistory(dom.id, { at: new Date().toISOString(), by: user.name ?? user.email, action: `Restauró la copia del ${new Date(snap.at).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo" })}`, records: current });
    for (const s of sets) {
      const [type, name] = s.split("|") as [DnsType, string];
      const want = snap.records.filter((r) => r.type === type && r.name === name);
      const have = current.filter((r) => r.type === type && r.name === name);
      if (JSON.stringify(want.map(recordKey).sort()) === JSON.stringify(have.map(recordKey).sort())) continue;
      await replaceSet(dom.name, type, name, want.map(cleanRecord));
    }
    await recordActivity({ actorId: user.id, verb: "dns.restored", entityType: "project", entityId: dom.id, projectId: dom.projectId, summary: `DNS ${dom.name}: restauró una copia anterior` });
    revalidatePath(`/infra/dominios/${dom.id}`);
    return { ok: true, info: "Zona restaurada." };
  } catch (err) {
    return fail(err);
  }
}
