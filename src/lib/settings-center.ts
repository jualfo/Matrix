/**
 * Ajustes del centro de ajustes (/ajustes): traduce entre los valores planos de la paleta
 * (`theme`, `widget.stats`, `billing.rnc`…) y donde vive cada dato en Matrix. Puro y con tests.
 */
import { z } from "zod";
import { validTaxId } from "@/lib/billing/money";
import { defaults as panelDefaults, widgets, type Panel, type Widget } from "@/lib/panel";

export type FlatValues = Record<string, string | boolean>;

export type SettingsSnapshot = {
  name: string;
  timezone: string;
  theme: "dark" | "light";
  panel: Panel;
  billing: BillingFields | null;
};

export const BILLING_TEXT = ["razonSocial", "nombreComercial", "rnc", "correo", "telefono", "website", "firmaNombre"] as const;
export type BillingFields = {
  razonSocial: string; nombreComercial: string; rnc: string; correo: string; telefono: string; website: string; firmaNombre: string;
  dueDays: number; ecfEnvironment: "TesteCF" | "CerteCF" | "eCF"; sello: boolean;
};

export const TIMEZONE_IDS = ["America/Santo_Domingo", "America/New_York", "America/Bogota", "America/Mexico_City", "Europe/Madrid", "UTC"] as const;
const WIDGET_IDS = Object.keys(widgets) as Widget[];

export function toFlat(s: SettingsSnapshot): FlatValues {
  const flat: FlatValues = {
    name: s.name,
    timezone: s.timezone,
    theme: s.theme,
    accent: s.panel.accent,
    density: s.panel.compact ? "compact" : "normal",
    font: s.panel.font,
  };
  for (const w of WIDGET_IDS) flat[`widget.${w}`] = !s.panel.hidden.includes(w);
  if (s.billing) {
    for (const k of BILLING_TEXT) flat[`billing.${k}`] = s.billing[k];
    flat["billing.dueDays"] = String(s.billing.dueDays);
    flat["billing.ecfEnvironment"] = s.billing.ecfEnvironment;
    flat["billing.sello"] = s.billing.sello;
  }
  return flat;
}

const text = (max: number) => z.string().trim().max(max);
const flatSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre").max(120),
  timezone: z.enum(TIMEZONE_IDS),
  theme: z.enum(["dark", "light"]),
  accent: z.enum(["verde", "azul", "violeta", "naranja"]),
  density: z.enum(["normal", "compact"]),
  font: z.enum(["normal", "system", "large"]),
  ...Object.fromEntries(WIDGET_IDS.map((w) => [`widget.${w}`, z.boolean()])),
  "billing.razonSocial": text(150),
  "billing.nombreComercial": text(150),
  "billing.rnc": z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => !v || validTaxId(v), "RNC o cédula no válido"),
  "billing.correo": z.union([z.literal(""), z.string().trim().email("Correo no válido")]),
  "billing.telefono": text(30),
  "billing.website": z.union([z.literal(""), z.string().trim().url("Dirección no válida").max(200)]),
  "billing.firmaNombre": text(40),
  "billing.dueDays": z.enum(["0", "7", "15", "30", "45", "60"]).transform(Number),
  "billing.ecfEnvironment": z.enum(["TesteCF", "CerteCF", "eCF"]),
  "billing.sello": z.boolean(),
}).partial();

export type SettingsPatch = {
  profile?: { name?: string; timezone?: string };
  theme?: "dark" | "light";
  panel?: Panel;
  billing?: Partial<BillingFields>;
};

/** Valida solo los ajustes que cambiaron y los agrupa por destino. Lanza ZodError si algo no es válido. */
export function toPatch(values: FlatValues, changedIds: string[], current: Panel = panelDefaults): SettingsPatch {
  const picked = Object.fromEntries(changedIds.filter((id) => id in values).map((id) => [id, values[id]]));
  const v = flatSchema.strict().parse(picked) as Record<string, unknown>;
  const patch: SettingsPatch = {};
  if ("name" in v || "timezone" in v) patch.profile = { name: v.name as string | undefined, timezone: v.timezone as string | undefined };
  if ("theme" in v) patch.theme = v.theme as "dark" | "light";

  const panelKeys = Object.keys(v).filter((k) => k === "accent" || k === "density" || k === "font" || k.startsWith("widget."));
  if (panelKeys.length) {
    const next: Panel = { ...current, hidden: [...current.hidden] };
    if ("accent" in v) next.accent = v.accent as Panel["accent"];
    if ("density" in v) next.compact = v.density === "compact";
    if ("font" in v) next.font = v.font as Panel["font"];
    for (const w of WIDGET_IDS) {
      const key = `widget.${w}`;
      if (!(key in v)) continue;
      next.hidden = v[key] ? next.hidden.filter((h) => h !== w) : [...new Set([...next.hidden, w])];
    }
    if (next.hidden.length >= WIDGET_IDS.length) throw new z.ZodError([{ code: "custom", path: ["widget.stats"], message: "Deja al menos un bloque visible en Inicio", input: undefined }]);
    patch.panel = next;
  }

  const billing = Object.keys(v).filter((k) => k.startsWith("billing."));
  if (billing.length) patch.billing = Object.fromEntries(billing.map((k) => [k.slice(8), v[k]])) as Partial<BillingFields>;
  return patch;
}
