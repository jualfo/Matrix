import { deflateRawSync } from "node:zlib";
import { expect, it } from "vitest";
import { parseBcrdXlsx, parseRateSheet, sharedStrings } from "@/lib/billing/fx-parse";

const SS = `<sst><si><t>Año</t></si><si><t>Mes</t></si><si><t>Día</t></si><si><t>Compra</t></si><si><t>Venta</t></si><si><t>Nov</t></si><si><t>Dic</t></si></sst>`;
const cell = (r: string, v: string | number, s = false) => `<c r="${r}"${s ? ' t="s"' : ' t="n"'}><v>${v}</v></c>`;
const SHEET = `<worksheet><sheetData>
<row r="3">${cell("A3", 0, true)}${cell("B3", 1, true)}${cell("C3", 2, true)}${cell("D3", 3, true)}${cell("E3", 4, true)}</row>
<row r="4">${cell("A4", 2026)}${cell("B4", 5, true)}${cell("C4", 30)}${cell("D4", 61.4)}${cell("E4", 61.8022)}</row>
<row r="5">${cell("C5", 1)}${cell("B5", 6, true)}${cell("D5", 61.5)}${cell("E5", 61.9)}</row>
<row r="6">${cell("A6", 2026)}${cell("B6", 6, true)}${cell("C6", 18)}${cell("D6", 60.6734)}${cell("E6", 61.1783)}</row>
</sheetData></worksheet>`;

it("lee las filas de tasas, arrastrando año y mes", () => {
  const rows = parseRateSheet(SHEET, sharedStrings(SS));
  expect(rows).toEqual([
    { day: "2026-11-30", buy: 61.4, sell: 61.8022 },
    { day: "2026-12-01", buy: 61.5, sell: 61.9 },
    { day: "2026-12-18", buy: 60.6734, sell: 61.1783 },
  ]);
});

/** Arma un .xlsx mínimo (zip con deflate) para probar el lector sin dependencias. */
function zip(files: Record<string, string>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = deflateRawSync(raw);
    const n = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, data);
    centrals.push(ch, n);
    off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

it("abre el xlsx del Banco Central y devuelve la última tasa", () => {
  const rows = parseBcrdXlsx(zip({ "xl/sharedStrings.xml": SS, "xl/worksheets/sheet1.xml": SHEET }));
  expect(rows.at(-1)).toEqual({ day: "2026-12-18", buy: 60.6734, sell: 61.1783 });
});
