import type { LegalField } from "@/db/schema";

/** Valores disponibles para una plantilla: los del cuestionario más los que vienen del cliente, el proyecto y Matrix. */
export type LegalContext = Record<string, string>;

export const BLANK = "__________";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** 2026-12-22 → «22 de diciembre de 2026». */
export function longDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]} de ${m[1]}`;
}

export function formatAmount(value: string, currency: string) {
  const n = Number(String(value).replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(n) || value === "") return value;
  return new Intl.NumberFormat("es-DO", { style: "currency", currency: currency === "USD" ? "USD" : "DOP" }).format(n).replace("US$", "US$ ").replace("RD$", "RD$ ");
}

/** Valor tal como va en el contrato: fechas largas y montos con su moneda. */
export function displayValue(field: LegalField | undefined, raw: string | undefined, ctx: LegalContext) {
  const v = (raw ?? "").trim();
  if (!v) return "";
  if (field?.type === "date") return longDate(v);
  if (field?.type === "money") return formatAmount(v, ctx.moneda || "DOP");
  if (field?.type === "number") return v;
  // Varias líneas en un campo largo: una viñeta por línea.
  if (field?.type === "textarea") {
    const lines = v.split(/\r?\n/).map((l) => l.replace(/^\s*[-*•]\s*/, "").trim()).filter(Boolean);
    if (lines.length > 1) return lines.map((l) => `- ${l}`).join("\n");
    return lines[0] ?? "";
  }
  return v;
}

/**
 * Rellena {{campo}} y {{#si campo}}…{{/si}} (también {{#if}}…{{/if}}).
 * Los campos vacíos quedan como una línea en blanco para completar a mano.
 */
export function fillTemplate(body: string, ctx: LegalContext, fields: LegalField[] = []) {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const value = (key: string) => {
    const f = byKey.get(key);
    const shown = f ? displayValue(f, ctx[key], ctx) : (ctx[key] ?? "").trim();
    return shown;
  };
  let out = body.replace(/\{\{#(?:si|if)\s+([\w.]+)\}\}([\s\S]*?)\{\{\/(?:si|if)\}\}/g, (_, key: string, inner: string) => (value(key) && value(key) !== "No" ? inner : ""));
  out = out.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => value(key) || BLANK);
  return out.replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** Campos {{…}} que usa un texto, sin repetir, en orden de aparición. */
export function placeholders(body: string) {
  return [...new Set([...body.matchAll(/\{\{[#/]?(?:si |if )?\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]).filter((k) => k !== "si" && k !== "if"))];
}

/** Campos obligatorios que faltan, con su etiqueta. */
export function missingFields(fields: LegalField[], data: Record<string, string>) {
  return fields.filter((f) => f.required && !(data[f.key] ?? "").trim()).map((f) => f.label);
}

/** Pasos del cuestionario en el orden en que aparecen. */
export function stepsOf(fields: LegalField[]) {
  return [...new Set(fields.map((f) => f.step))];
}

/* ─── Markdown mínimo para el PDF y la vista web ─────────────────────────── */

export type Block = { kind: "title" | "heading" | "para" | "bullet" | "number"; text: string; n?: number };

/** # Título · ## Sección · párrafos · «- » viñetas · «1. » numeradas. Las líneas seguidas forman un párrafo. */
export function blocksOf(md: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: "para", text: para.join(" ") });
    para = [];
  };
  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^#\s+(.*)$/.exec(line))) {
      flush();
      out.push({ kind: "title", text: m[1] });
    } else if ((m = /^#{2,3}\s+(.*)$/.exec(line))) {
      flush();
      out.push({ kind: "heading", text: m[1] });
    } else if ((m = /^\s*[-*]\s+(.*)$/.exec(line))) {
      flush();
      out.push({ kind: "bullet", text: m[1] });
    } else if ((m = /^\s*(\d+)[.)]\s+(.*)$/.exec(line))) {
      flush();
      out.push({ kind: "number", text: m[2], n: Number(m[1]) });
    } else para.push(line.trim());
  }
  flush();
  return out;
}

/** Trozos con o sin negrita (**así**). */
export function boldRuns(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((t) => (t.startsWith("**") && t.endsWith("**") ? { text: t.slice(2, -2), bold: true } : { text: t, bold: false }));
}
