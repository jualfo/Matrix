"use server";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { readStored } from "@/lib/files/storage";
import { askAi, extractJson } from "@/lib/ai/oneshot";

export type ScanValue = { path: string; value: string; source?: string; confidence: number; note?: string };
export type ScanResult = { lines?: string[]; title?: string; values?: ScanValue[]; error?: string };

const SYSTEM = `Lees facturas, recibos y comprobantes de República Dominicana (y de otros países).
Respondes SOLO con JSON válido, sin texto fuera:
{
  "title": "tipo de documento tal como aparece (p. ej. Factura de crédito fiscal, Recibo, Ticket)",
  "lines": ["transcripción fiel del documento, una línea por renglón, en orden, sin inventar nada"],
  "values": [{"path": "<campo>", "value": "<valor>", "source": "<texto EXACTO de una de las líneas donde lo viste>", "confidence": 0.0-1.0, "note": "opcional, en español, si hay duda"}]
}
Campos (path) y formato del valor:
- supplierName: nombre del comercio o proveedor
- supplierRnc: RNC o cédula del proveedor, solo dígitos
- ncf: NCF o e-NCF (B0100000001, E310000000001)
- date: fecha del documento en YYYY-MM-DD
- currency: DOP o USD (RD$ = DOP)
- subtotal: monto antes de impuestos, número con punto decimal (1250.00)
- itbis: ITBIS o impuesto total, número
- tip: propina legal (10 %) si aparece, número
- total: total pagado, número
- paymentMethod: Efectivo, Tarjeta, Transferencia u otro, si aparece
- category: tu sugerencia de categoría corta en español (Supermercado, Combustible, Restaurantes, Hosting y dominios, Software y suscripciones, Equipos, Salud y farmacia, Luz, Agua, Internet y teléfono, Transporte, Otros)
- lineItems.<n>.description / lineItems.<n>.quantity / lineItems.<n>.amount: cada artículo (máximo 30), empezando en 0
Omite los campos que no aparezcan. "source" debe copiar exactamente el fragmento de la línea. La confianza baja si está borroso o lo deduces.`;

/** Lee una factura o recibo subido con la IA del usuario (Claude, por su plan). */
export async function scanReceipt(fileId: string): Promise<ScanResult> {
  await authorize("billing.manage");
  const [f] = await db().select().from(schema.files).where(eq(schema.files.id, z.string().parse(fileId))).limit(1);
  if (!f) return { error: "El archivo ya no existe." };
  let data = await readStored(f.storageKey);
  let mediaType = f.mimeType;
  if (mediaType.startsWith("image/")) {
    // Fotos del móvil: se giran según EXIF y se reducen (menos tokens, mismo texto legible).
    data = await sharp(data).rotate().resize(2000, 2000, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    mediaType = "image/jpeg";
  }
  try {
    const { text } = await askAi("Lee este documento y devuelve el JSON pedido.", SYSTEM, "claude", [{ mediaType, data }]);
    const raw = extractJson<{ title?: string; lines?: unknown[]; values?: unknown[] }>(text);
    const lines = (raw.lines ?? []).map(String).filter((l) => l.trim()).slice(0, 400);
    const values = z
      .array(z.object({ path: z.string(), value: z.coerce.string(), source: z.string().optional(), confidence: z.coerce.number().min(0).max(1).catch(0.6), note: z.string().optional() }))
      .catch([])
      .parse(raw.values ?? []);
    return { lines, title: raw.title, values };
  } catch (err) {
    return { error: err instanceof SyntaxError ? "La IA no devolvió datos legibles. Prueba con una foto más nítida." : err instanceof Error ? err.message : "No se pudo leer el documento." };
  }
}
