import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "Mi Proyecto Web" → "mi-proyecto-web" */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** "La Ibérica Tienda" → "LIT"; "Matrix" → "MAT" */
export function projectKey(name: string): string {
  const words = slugify(name).split("-").filter(Boolean);
  const key = words.length >= 2 ? words.map((w) => w[0]).join("") : (words[0] ?? "prj").slice(0, 3);
  return key.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "PRJ";
}

/** Posición entre dos tarjetas del Kanban (orden fraccional). */
export function positionBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return 1000;
  if (before === null) return (after as number) - 1000;
  if (after === null) return before + 1000;
  return (before + after) / 2;
}

const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
export function timeAgo(date: Date, now = new Date()): string {
  const s = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(s, "second");
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(s / 86400), "day");
  return date.toLocaleDateString("es-DO", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d + (d.length === 10 ? "T12:00:00" : "")) : d;
  return date.toLocaleDateString("es-DO", { day: "numeric", month: "short", year: "numeric" });
}

/** Días que faltan hasta una fecha (negativo si ya pasó). */
export function daysUntil(date: string | null, now: Date = new Date()): number | null {
  if (!date) return null;
  return Math.ceil((new Date(date + "T23:59:59").getTime() - now.getTime()) / 86400000);
}

/** Días enteros desde ahora hasta una fecha (negativo si ya pasó). */
export function daysLeft(date: Date, now: Date = new Date()): number {
  return Math.floor((date.getTime() - now.getTime()) / 86400000);
}

/** Texto escrito por alguien, listo para un LIKE: escapa los comodines % y _ (y la barra) para que «%» no traiga todo. */
export function likeText(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}
