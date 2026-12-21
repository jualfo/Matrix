/** Tipos de la caja de mensaje de IA 360 (adaptada del bloque Pro «AI composer» de Arc). Los datos vienen de Matrix. */

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export const efforts: Effort[] = ["low", "medium", "high", "xhigh", "max"];
export const effortLabel: Record<Effort, string> = { low: "Bajo", medium: "Medio", high: "Alto", xhigh: "Muy alto", max: "Máximo" };

export type ModelMarkId = "claude" | "openai" | "gemini";

export interface ComposerModel {
  id: string;
  /** Nombre completo en el menú, por ejemplo «Claude Opus». */
  name: string;
  /** Nombre corto en la ficha. */
  short: string;
  /** Una línea corta bajo el nombre. */
  note: string;
  mark: ModelMarkId;
  /** Solo los modelos que aceptan esfuerzo lo muestran. Matrix no lo usa todavía. */
  defaultEffort?: Effort;
  /** Sin conectar: se ve en el menú pero no se puede enviar. */
  disabled?: boolean;
}

/** «/» en la caja: al elegir uno, su texto sustituye al comando. */
export interface SlashCommand { id: string; label: string; hint: string; body: string }

export type ContextKind = "project" | "code" | "sheet" | "pdf";
/** «@» en la caja: se queda como ficha en el texto. */
export interface ContextItem { id: string; label: string; group: string; meta: string; kind: ContextKind }
