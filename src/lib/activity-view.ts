import type { Activity as ActivityRow } from "@/db/schema";
import type { ActivityEntry } from "@/components/arc/blocks/activity-feed/activity-feed-data";

const TZ = "America/Santo_Domingo";
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type ActivitySource = { activity: ActivityRow; actorName: string | null; actorImage: string | null };

/** Filas del registro → eventos del bloque. Fechas y textos se calculan aquí para que servidor y navegador coincidan. */
export function toActivityEntries(rows: ActivitySource[], labels: Record<string, string>, now = new Date()): ActivityEntry[] {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000));
  return rows.map(({ activity: a, actorName, actorImage }) => {
    const day = dayKey(a.createdAt);
    const failed = a.verb.endsWith(".failed") || a.verb.endsWith(".denied");
    return {
      id: String(a.id),
      kind: a.entityType,
      actor: actorName ?? "Matrix",
      image: actorImage,
      text: a.summary,
      area: labels[a.entityType] ?? "Matrix",
      day,
      dayTitle: day === today ? "Hoy" : day === yesterday ? "Ayer" : capital(a.createdAt.toLocaleDateString("es-DO", { weekday: "long", timeZone: TZ })),
      dayDate: a.createdAt.toLocaleDateString("es-DO", { day: "numeric", month: "short", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" as const }), timeZone: TZ }),
      time: a.createdAt.toLocaleTimeString("es-DO", { hour: "numeric", minute: "2-digit", timeZone: TZ }),
      failed,
      facts: [
        { label: "Fecha", value: a.createdAt.toLocaleString("es-DO", { dateStyle: "long", timeStyle: "medium", timeZone: TZ }) },
        { label: "Evento", value: a.verb, mono: true },
        ...(a.ip ? [{ label: "IP", value: a.ip, mono: true }] : []),
      ],
    };
  });
}
