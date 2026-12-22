"use server";
import dns from "node:dns/promises";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { sslInfo } from "@/lib/infra/checks";

const RESOLVERS = [
  { name: "Cloudflare", ip: "1.1.1.1" },
  { name: "Google", ip: "8.8.8.8" },
  { name: "Quad9", ip: "9.9.9.9" },
];

const recordSchema = z.object({ id: z.string(), type: z.enum(["A", "AAAA", "CNAME", "TXT", "CAA", "MX"]), name: z.string(), value: z.string() });
type Rec = z.infer<typeof recordSchema>;
type Check = { id: string; status: "valid" | "missing" | "invalid"; detail?: string; found?: string; fix?: string };

const host = (domain: string, name: string) => (name === "@" ? domain : `${name}.${domain}`);
const strip = (s: string) => s.replace(/\.$/, "").toLowerCase();

async function query(resolverIp: string, rec: Rec, domain: string): Promise<string[]> {
  const r = new dns.Resolver({ timeout: 3000, tries: 1 });
  r.setServers([resolverIp]);
  const h = host(domain, rec.name);
  try {
    if (rec.type === "A") return await r.resolve4(h);
    if (rec.type === "AAAA") return await r.resolve6(h);
    if (rec.type === "CNAME") {
      const c = await r.resolveCname(h).catch(() => [] as string[]);
      if (c.length) return c.map(strip);
      // Sin CNAME: sirve si el nombre resuelve a lo mismo que el destino.
      const [mine, theirs] = await Promise.all([r.resolve4(h).catch(() => [] as string[]), r.resolve4(rec.value).catch(() => [] as string[])]);
      return mine.length && mine.every((ip) => theirs.includes(ip)) ? [strip(rec.value)] : mine;
    }
    if (rec.type === "TXT") return (await r.resolveTxt(h)).map((t) => t.join(""));
    if (rec.type === "MX") return (await r.resolveMx(h)).map((m) => strip(m.exchange));
    return (await r.resolveCaa(h)).map((c) => String(c.issue ?? c.issuewild ?? ""));
  } catch {
    return [];
  }
}

async function ownedDomain(domain: string) {
  await authorize("infra.view");
  const name = z.string().trim().toLowerCase().max(253).parse(domain);
  const [row] = await db().select({ id: schema.domains.id }).from(schema.domains).where(eq(schema.domains.name, name)).limit(1);
  if (!row) throw new Error("Ese dominio no está en Matrix.");
  return name;
}

/** Revisa cada registro esperado contra tres DNS públicos. */
export async function verifyDomainRecords(domain: string, records: Rec[]) {
  const name = await ownedDomain(domain);
  const list = z.array(recordSchema).max(10).parse(records);
  const byResolver = await Promise.all(RESOLVERS.map((res) => Promise.all(list.map((rec) => query(res.ip, rec, name)))));
  let propagated = 0;
  for (const answers of byResolver) if (list.every((rec, i) => answers[i].map(strip).includes(strip(rec.value)))) propagated++;
  const checks: Check[] = list.map((rec, i) => {
    const seen = [...new Set(byResolver.flatMap((answers) => answers[i]).map(strip))];
    const okCount = byResolver.filter((answers) => answers[i].map(strip).includes(strip(rec.value))).length;
    if (okCount === RESOLVERS.length) return { id: rec.id, status: "valid", detail: `Correcto en ${okCount} de ${RESOLVERS.length}` };
    if (!seen.length) return { id: rec.id, status: "missing", detail: "Todavía no aparece" };
    if (okCount > 0) return { id: rec.id, status: "missing", detail: `Propagando: ${okCount} de ${RESOLVERS.length}` };
    return { id: rec.id, status: "invalid", found: seen.slice(0, 2).join(", "), fix: `Cámbialo a ${rec.value} en tu proveedor de DNS.` };
  });
  return { records: checks, regions: { propagated, total: RESOLVERS.length } };
}

/** Certificado SSL que sirve hoy el dominio. */
export async function domainCertificate(domain: string) {
  const name = await ownedDomain(domain);
  const info = await sslInfo(name);
  if (info.error && !info.issuer) throw new Error(info.error);
  return {
    issuer: info.issuer || "desconocido",
    renews: new Intl.DateTimeFormat("es-DO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Santo_Domingo" }).format(info.validTo),
  };
}
