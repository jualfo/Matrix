import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";

export type EcfEnvironment = "TesteCF" | "CerteCF" | "eCF";

export type BillingSettings = {
  rnc: string;
  razonSocial: string;
  nombreComercial: string;
  direccion: string;
  municipio: string;
  provincia: string;
  telefono: string;
  correo: string;
  website: string;
  actividadEconomica: string;
  /** Persona física que presta servicios: el cliente agente de retención retiene 100% ITBIS y 10% ISR. */
  retainItbisPct: number;
  retainIsrPct: number;
  dueDays: number;
  defaultTerms: string;
  paymentInfo: string;
  ecfEnvironment: EcfEnvironment;
  /** Certificado .p12 en base64, cifrado. */
  certificate: string | null;
  certificatePassword: string | null;
  certificateInfo: { subject: string; issuer: string; validTo: string } | null;
  reminderDays: number[];
  /** Factura impresa: logo SVG (vacío = assets/billing/logo.svg), nombre con el que se firma y sello de tinta. */
  logoSvg: string;
  firmaNombre: string;
  sello: boolean;
  selloCentro: string;
};

export const DEFAULT_BILLING: BillingSettings = {
  rnc: "",
  razonSocial: "",
  nombreComercial: "",
  direccion: "",
  municipio: "",
  provincia: "",
  telefono: "",
  correo: "",
  website: "",
  actividadEconomica: "",
  retainItbisPct: 100,
  retainIsrPct: 10,
  dueDays: 15,
  defaultTerms: "Pago a 15 días. Gracias por su confianza.",
  paymentInfo: "",
  ecfEnvironment: "TesteCF",
  certificate: null,
  certificatePassword: null,
  certificateInfo: null,
  reminderDays: [3, 7, 15],
  logoSvg: "",
  firmaNombre: "",
  sello: true,
  selloCentro: "",
};

const KEY = { scope: "workspace" as const, ownerId: "workspace", key: "billing" };

export async function getBillingSettings(): Promise<BillingSettings> {
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, KEY.scope), eq(schema.settings.ownerId, KEY.ownerId), eq(schema.settings.key, KEY.key)))
    .limit(1);
  return { ...DEFAULT_BILLING, ...((row?.value as Partial<BillingSettings>) ?? {}) };
}

export async function saveBillingSettings(patch: Partial<BillingSettings>) {
  const current = await getBillingSettings();
  const value = { ...current, ...patch };
  await db()
    .insert(schema.settings)
    .values({ ...KEY, value })
    .onDuplicateKeyUpdate({ set: { value } });
  return value;
}

export function emitterReady(s: BillingSettings) {
  return !!(s.rnc && s.razonSocial && s.direccion);
}
