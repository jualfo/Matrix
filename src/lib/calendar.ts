import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gte, isNotNull, lt, lte, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { googleAccessToken, listIntegrations } from "@/lib/integrations";

export type CalItem = {
  id: string;
  source: "google" | "matrix" | "task" | "milestone" | "invoice";
  title: string;
  start: string; // ISO o YYYY-MM-DD si allDay
  end: string;
  allDay: boolean;
  color: string;
  href?: string;
  location?: string | null;
  account?: string;
  notes?: string | null;
  /** Se puede editar desde Matrix (eventos propios y de Google Calendar). */
  editable?: boolean;
  /** Enlace externo (p. ej. abrir en Google Calendar). */
  externalUrl?: string;
  projectId?: string | null;
};

const TZ = "America/Santo_Domingo";

type GEvent = {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  status?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
};

export async function googleCalendarAccounts(userId: string) {
  return (await listIntegrations(userId, "google")).filter((i) => i.scopes.includes("calendar"));
}

export async function calendarItems(userId: string, from: Date, to: Date): Promise<{ items: CalItem[]; errors: string[] }> {
  const d = db();
  const fromDay = from.toISOString().slice(0, 10);
  const toDay = to.toISOString().slice(0, 10);
  const errors: string[] = [];

  const [local, tasks, milestones, invoices, google] = await Promise.all([
    d
      .select({ e: schema.events, color: schema.projects.color, slug: schema.projects.slug })
      .from(schema.events)
      .leftJoin(schema.projects, eq(schema.events.projectId, schema.projects.id))
      .where(and(eq(schema.events.ownerId, userId), lt(schema.events.startsAt, to), gte(schema.events.endsAt, from))),
    d
      .select({ t: schema.tasks, key: schema.projects.key, color: schema.projects.color, slug: schema.projects.slug })
      .from(schema.tasks)
      .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
      .where(and(isNotNull(schema.tasks.dueDate), gte(schema.tasks.dueDate, fromDay), lte(schema.tasks.dueDate, toDay), ne(schema.tasks.status, "done"))),
    d
      .select({ m: schema.milestones, color: schema.projects.color, slug: schema.projects.slug, name: schema.projects.name })
      .from(schema.milestones)
      .innerJoin(schema.projects, eq(schema.milestones.projectId, schema.projects.id))
      .where(and(isNotNull(schema.milestones.dueDate), gte(schema.milestones.dueDate, fromDay), lte(schema.milestones.dueDate, toDay))),
    d
      .select({ i: schema.invoices, client: schema.clients.name })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .where(and(eq(schema.invoices.status, "issued"), isNotNull(schema.invoices.dueDate), gte(schema.invoices.dueDate, fromDay), lte(schema.invoices.dueDate, toDay))),
    googleItems(userId, from, to, errors),
  ]);

  const items: CalItem[] = [
    ...google,
    ...local.map(({ e, color, slug }) => ({
      id: `m:${e.id}`,
      source: "matrix" as const,
      title: e.title,
      start: e.allDay ? e.startsAt.toISOString().slice(0, 10) : e.startsAt.toISOString(),
      end: e.allDay ? e.endsAt.toISOString().slice(0, 10) : e.endsAt.toISOString(),
      allDay: e.allDay,
      color: color ?? "#64748b",
      location: e.location,
      notes: e.notes,
      projectId: e.projectId,
      editable: true,
      href: slug ? `/proyectos/${slug}` : undefined,
    })),
    ...tasks.map(({ t, key, color, slug }) => ({
      id: `t:${t.id}`,
      source: "task" as const,
      title: `${key}-${t.number} ${t.title}`,
      start: t.dueDate!,
      end: t.dueDate!,
      allDay: true,
      color,
      href: `/proyectos/${slug}/tareas?t=${t.id}`,
    })),
    ...milestones.map(({ m, color, slug, name }) => ({
      id: `h:${m.id}`,
      source: "milestone" as const,
      title: `◆ ${m.name} (${name})`,
      start: m.dueDate!,
      end: m.dueDate!,
      allDay: true,
      color,
      href: `/proyectos/${slug}`,
    })),
    ...invoices.map(({ i, client }) => ({
      id: `f:${i.id}`,
      source: "invoice" as const,
      title: `Cobro: ${client} (${i.currency} ${i.total.toLocaleString("es-DO")})`,
      start: i.dueDate!,
      end: i.dueDate!,
      allDay: true,
      color: "#eab308",
      href: `/facturacion/${i.id}`,
    })),
  ];
  items.sort((a, b) => a.start.localeCompare(b.start));
  return { items, errors };
}

async function googleItems(userId: string, from: Date, to: Date, errors: string[]): Promise<CalItem[]> {
  const accounts = await googleCalendarAccounts(userId);
  const out = await Promise.all(
    accounts.map(async (acc) => {
      try {
        const token = await googleAccessToken(acc.id);
        const params = new URLSearchParams({
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          singleEvents: "true",
          orderBy: "startTime",
          maxResults: "250",
          timeZone: TZ,
        });
        const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`Google Calendar ${res.status}`);
        const data = (await res.json()) as { items?: GEvent[] };
        return (data.items ?? [])
          .filter((e) => e.status !== "cancelled")
          .map((e) => ({
            id: `g:${acc.id}:${e.id}`,
            source: "google" as const,
            title: e.summary ?? "(sin título)",
            start: e.start.dateTime ?? e.start.date ?? "",
            end: e.end.dateTime ?? e.end.date ?? "",
            allDay: !e.start.dateTime,
            color: "#3b82f6",
            externalUrl: e.htmlLink,
            location: e.location,
            notes: e.description ?? null,
            account: acc.account,
            editable: true,
          }));
      } catch (err) {
        errors.push(`${acc.account}: ${err instanceof Error ? err.message : "error"}`);
        return [];
      }
    }),
  );
  return out.flat();
}

export type GoogleEventCreate = { title: string; start: string; end: string; allDay: boolean; location?: string; description?: string; attendees?: string[] };

/**
 * Crea un evento en el calendario principal. Con `meet` le añade una videollamada de Google Meet y devuelve su enlace.
 * `notify` decide si Google envía su propia invitación a los asistentes (por defecto, sí cuando hay asistentes).
 */
export async function createGoogleEventDetailed(
  integrationId: string,
  ev: GoogleEventCreate & { meet?: boolean; notify?: boolean },
): Promise<{ id: string; meetUrl: string | null; htmlLink: string | null }> {
  const token = await googleAccessToken(integrationId);
  const when = (v: string) => (ev.allDay ? { date: v.slice(0, 10) } : { dateTime: v, timeZone: TZ });
  const q = new URLSearchParams();
  if (ev.notify ?? !!ev.attendees?.length) q.set("sendUpdates", "all");
  else q.set("sendUpdates", "none");
  if (ev.meet) q.set("conferenceDataVersion", "1");
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: ev.title,
      location: ev.location,
      description: ev.description,
      start: when(ev.start),
      end: when(ev.end),
      attendees: ev.attendees?.map((email) => ({ email })),
      ...(ev.meet ? { conferenceData: { createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Google Calendar ${res.status}: ${(await res.text()).slice(0, 160)}`);
  type Ev = { id: string; htmlLink?: string; hangoutLink?: string; conferenceData?: { createRequest?: { status?: { statusCode?: string } }; entryPoints?: { entryPointType: string; uri: string }[] } };
  let data = (await res.json()) as Ev;
  const link = (e: Ev) => e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri ?? null;
  // A veces Google crea la videollamada un instante después: se pregunta de nuevo un par de veces.
  for (let i = 0; ev.meet && !link(data) && i < 3; i++) {
    await new Promise((r) => setTimeout(r, 1200));
    const again = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(data.id)}?conferenceDataVersion=1`, { headers: { Authorization: `Bearer ${token}` } });
    if (again.ok) data = (await again.json()) as Ev;
  }
  return { id: data.id, meetUrl: link(data), htmlLink: data.htmlLink ?? null };
}

export async function createGoogleEvent(integrationId: string, ev: GoogleEventCreate): Promise<string> {
  return (await createGoogleEventDetailed(integrationId, ev)).id;
}

/** Huecos ocupados del calendario principal (freeBusy). */
export async function googleBusy(integrationId: string, from: Date, to: Date): Promise<{ start: number; end: number }[]> {
  const token = await googleAccessToken(integrationId);
  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), timeZone: TZ, items: [{ id: "primary" }] }),
  });
  if (!res.ok) throw new Error(`Google Calendar ${res.status}`);
  const data = (await res.json()) as { calendars: Record<string, { busy?: { start: string; end: string }[] }> };
  return (data.calendars.primary?.busy ?? []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
}

type GoogleEventInput = { title: string; start: string; end: string; allDay: boolean; location?: string; description?: string };

function googleTimes(ev: GoogleEventInput) {
  const when = (v: string) => (ev.allDay ? { date: v.slice(0, 10) } : { dateTime: v, timeZone: TZ });
  return { start: when(ev.start), end: when(ev.end) };
}

export async function updateGoogleEvent(integrationId: string, eventId: string, ev: GoogleEventInput) {
  const token = await googleAccessToken(integrationId);
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ summary: ev.title, location: ev.location ?? "", description: ev.description ?? "", ...googleTimes(ev) }),
  });
  if (!res.ok) throw new Error(`Google Calendar ${res.status}: ${(await res.text()).slice(0, 160)}`);
}

export async function deleteGoogleEvent(integrationId: string, eventId: string) {
  const token = await googleAccessToken(integrationId);
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok && res.status !== 410) throw new Error(`Google Calendar ${res.status}`);
}
