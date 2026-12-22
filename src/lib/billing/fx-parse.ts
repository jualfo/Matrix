import { inflateRawSync } from "node:zlib";

/** Tasa de un día: compra y venta en RD$ por US$. */
export type DayRate = { day: string; buy: number; sell: number };

const MONTHS: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, sept: 9, set: 9, oct: 10, nov: 11, dic: 12 };

/** Lee un archivo de un .xlsx (zip) por su ruta, con el directorio central del zip. Sin dependencias. */
export function zipEntry(zip: Buffer, name: string): Buffer | null {
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65_557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("El archivo del Banco Central no es un xlsx válido.");
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) break;
    const method = zip.readUInt16LE(p + 10);
    const size = zip.readUInt32LE(p + 20);
    const nameLen = zip.readUInt16LE(p + 28);
    const extraLen = zip.readUInt16LE(p + 30);
    const commentLen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const entry = zip.toString("utf8", p + 46, p + 46 + nameLen);
    if (entry === name) {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + size);
      return method === 0 ? Buffer.from(data) : inflateRawSync(data);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Textos compartidos del libro (xl/sharedStrings.xml). */
export function sharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
}

/**
 * Filas de la hoja de tasas del Banco Central: Año | Mes | Día | Compra | Venta.
 * El año y el mes pueden venir vacíos en filas seguidas (celdas combinadas): se arrastran.
 */
export function parseRateSheet(xml: string, strings: string[]): DayRate[] {
  const out: DayRate[] = [];
  let year = 0;
  let month = 0;
  for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: Record<string, string> = {};
    for (const c of row[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[3] ?? "")?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3] ?? "")?.[1];
      if (v === undefined) continue;
      cells[c[1]] = / t="s"/.test(c[2]) ? (strings[Number(v)] ?? "") : decode(v);
    }
    const y = Number(cells.A);
    if (Number.isInteger(y) && y > 1900) year = y;
    if (cells.B) {
      const m = MONTHS[cells.B.trim().toLowerCase().slice(0, 4).replace(/\.$/, "")] ?? MONTHS[cells.B.trim().toLowerCase().slice(0, 3)];
      if (m) month = m;
    }
    const d = Number(cells.C);
    const buy = Number(cells.D);
    const sell = Number(cells.E);
    if (!year || !month || !Number.isInteger(d) || d < 1 || d > 31 || !(buy > 0) || !(sell > 0)) continue;
    out.push({ day: `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`, buy, sell });
  }
  return out;
}

/** El xlsx completo del Banco Central → tasas diarias (primera hoja). */
export function parseBcrdXlsx(buf: Buffer): DayRate[] {
  const sheet = zipEntry(buf, "xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("El archivo del Banco Central no tiene la hoja de tasas.");
  const ss = zipEntry(buf, "xl/sharedStrings.xml");
  return parseRateSheet(sheet.toString("utf8"), ss ? sharedStrings(ss.toString("utf8")) : []);
}
