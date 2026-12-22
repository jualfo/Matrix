import "server-only";
import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { and, eq, like, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { likeText } from "@/lib/utils";

const run = promisify(execFile);
const URL_RNC = "https://www.dgii.gov.do/app/WebApps/Consultas/RNC/DGII_RNC.zip";
const META = { scope: "workspace" as const, ownerId: "workspace", key: "dgii_rnc_sync" };

export type RncRow = typeof schema.dgiiRnc.$inferSelect;
export type SyncInfo = { at: string; rows: number; ms: number; lastModified: string | null };

export async function rncSyncInfo(): Promise<SyncInfo | null> {
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, META.scope), eq(schema.settings.ownerId, META.ownerId), eq(schema.settings.key, META.key)))
    .limit(1);
  return (row?.value as SyncInfo | undefined) ?? null;
}

const clip = (v: string | undefined, n: number) => {
  const t = (v ?? "").trim();
  return t ? t.slice(0, n) : null;
};

/**
 * Descarga el padrón de la DGII (~800 000 contribuyentes) y lo carga en la base de datos.
 * Solo vuelve a cargar si el archivo cambió desde la última vez (o si se fuerza).
 */
let running: Promise<SyncInfo & { skipped?: boolean }> | null = null;

/** Una sola carga a la vez: si ya hay una en marcha, se espera a esa. */
export function syncRnc(force = false) {
  running ??= doSync(force).finally(() => (running = null));
  return running;
}

async function doSync(force: boolean): Promise<SyncInfo & { skipped?: boolean }> {
  const t0 = Date.now();
  const prev = await rncSyncInfo();
  // La DGII rechaza clientes sin un User-Agent de navegador.
  const headers = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36" };
  const head = await fetch(URL_RNC, { method: "HEAD", headers }).catch(() => null);
  const lastModified = head?.headers.get("last-modified") ?? null;
  if (!force && prev && lastModified && prev.lastModified === lastModified) return { ...prev, skipped: true };

  const res = await fetch(URL_RNC, { headers });
  if (!res.ok || !(res.headers.get("content-type") ?? "").match(/zip|octet/)) throw new Error(`La DGII respondió ${res.status} al descargar el padrón.`);
  const dir = await mkdtemp(path.join(tmpdir(), "dgii-rnc-"));
  try {
    const zip = path.join(dir, "rnc.zip");
    await writeFile(zip, Buffer.from(await res.arrayBuffer()));
    await run("unzip", ["-o", "-q", zip, "-d", dir], { maxBuffer: 1024 * 1024 });
    const find = async (d: string): Promise<string | null> => {
      for (const e of await readdir(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) {
          const r = await find(p);
          if (r) return r;
        } else if (/\.txt$/i.test(e.name)) return p;
      }
      return null;
    };
    const txt = await find(dir);
    if (!txt) throw new Error("El zip de la DGII no trae el TXT esperado.");
    // Se lee línea a línea: el TXT pesa >100 MB y cargarlo entero dispara la memoria del proceso.
    const lines = createInterface({ input: createReadStream(txt, { encoding: "latin1" }), crlfDelay: Infinity });
    const d = db();
    let batch: (typeof schema.dgiiRnc.$inferInsert)[] = [];
    let rows = 0;
    const flush = async () => {
      if (!batch.length) return;
      await d
        .insert(schema.dgiiRnc)
        .values(batch)
        .onDuplicateKeyUpdate({
          set: {
            name: sql`VALUES(${schema.dgiiRnc.name})`,
            commercialName: sql`VALUES(${schema.dgiiRnc.commercialName})`,
            activity: sql`VALUES(${schema.dgiiRnc.activity})`,
            startDate: sql`VALUES(${schema.dgiiRnc.startDate})`,
            status: sql`VALUES(${schema.dgiiRnc.status})`,
            regime: sql`VALUES(${schema.dgiiRnc.regime})`,
          },
        });
      rows += batch.length;
      batch = [];
    };
    for await (const line of lines) {
      const f = line.split("|");
      const rnc = (f[0] ?? "").replace(/\D/g, "");
      if (rnc.length !== 9 && rnc.length !== 11) continue;
      const name = clip(f[1], 255);
      if (!name) continue;
      batch.push({ rnc, name, commercialName: clip(f[2], 255), activity: clip(f[3], 160), startDate: clip(f[8], 10), status: clip(f[9], 30), regime: clip(f[10], 30) });
      if (batch.length >= 3000) await flush();
    }
    await flush();
    const info: SyncInfo = { at: new Date().toISOString(), rows, ms: Date.now() - t0, lastModified };
    await d.insert(schema.settings).values({ ...META, value: info }).onDuplicateKeyUpdate({ set: { value: info } });
    return info;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function findRnc(rnc: string): Promise<RncRow | null> {
  const clean = rnc.replace(/\D/g, "");
  if (clean.length !== 9 && clean.length !== 11) return null;
  const [row] = await db().select().from(schema.dgiiRnc).where(eq(schema.dgiiRnc.rnc, clean)).limit(1);
  return row ?? null;
}

/** Busca por RNC (prefijo) o por nombre/razón social/nombre comercial. */
export async function searchRnc(q: string, limit = 8): Promise<RncRow[]> {
  const term = q.trim();
  if (term.length < 3) return [];
  const digits = term.replace(/[-\s]/g, "");
  if (/^\d+$/.test(digits)) return db().select().from(schema.dgiiRnc).where(like(schema.dgiiRnc.rnc, `${digits}%`)).limit(limit);
  const words = term
    .toUpperCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 6);
  if (!words.length) return [];
  const boolean = words.map((w) => `+${w}*`).join(" ");
  const rows = await db()
    .select()
    .from(schema.dgiiRnc)
    .where(or(sql`MATCH(${schema.dgiiRnc.name}, ${schema.dgiiRnc.commercialName}) AGAINST (${boolean} IN BOOLEAN MODE)`, like(schema.dgiiRnc.name, `${likeText(term.toUpperCase())}%`)))
    .limit(limit * 3);
  // Activos primero.
  return rows.sort((a, b) => Number(b.status === "ACTIVO") - Number(a.status === "ACTIVO")).slice(0, limit);
}
