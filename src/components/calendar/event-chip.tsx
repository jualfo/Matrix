"use client";
import { FormError } from "@/components/ui/form-error";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { EventPeriod } from "@/components/ui/period";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ExternalLink, Loader2, MapPin, Pencil, Trash2 } from "lucide-react";
import type { CalItem } from "@/lib/calendar";
import { dayOf, timeOf } from "@/lib/dates";
import { deleteCalendarItem, updateCalendarItem } from "@/lib/actions/calendar";
import type { ActionState } from "@/lib/actions/result";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";

const SOURCE: Record<CalItem["source"], string> = {
  google: "Google Calendar",
  matrix: "Evento de Matrix",
  task: "Tarea",
  milestone: "Hito",
  invoice: "Cobro",
};

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Santo_Domingo" });

/** Evento del calendario: siempre dentro de su celda; al pulsarlo se abre aquí mismo para verlo o editarlo. */
export function EventChip({ item, compact, projects = [] }: { item: CalItem; compact?: boolean; projects?: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-md border-l-2 bg-muted/60 px-1.5 py-1 text-left text-[11px] leading-tight hover:bg-muted"
        style={{ borderColor: item.color }}
        title={[item.title, item.location, item.account].filter(Boolean).join(" · ")}
      >
        {!item.allDay && <span className="shrink-0 tabular-nums text-muted-foreground">{timeOf(item.start)}</span>}
        <span className={cn("min-w-0 flex-1", compact ? "truncate" : "line-clamp-2 break-words")}>{item.title}</span>
      </button>
      {open && <EventDialog item={item} projects={projects} onClose={() => setOpen(false)} />}
    </>
  );
}

function EventDialog({ item, projects, onClose }: { item: CalItem; projects: { id: string; name: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [allDay, setAllDay] = useState(item.allDay);
  const [deleting, startDelete] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [state, action] = useActionState(async (p: ActionState, fd: FormData) => {
    const r = await updateCalendarItem(p, fd);
    if (r?.ok) {
      onClose();
      router.refresh();
    }
    return r;
  }, undefined);

  const startDay = dayOf(item.start);
  // En Google los eventos de día completo terminan el día siguiente (exclusivo).
  const endDayRaw = dayOf(item.end || item.start);
  const endDay = item.allDay && item.source === "google" && endDayRaw > startDay ? new Date(new Date(`${endDayRaw}T12:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10) : endDayRaw;
  const when = item.allDay
    ? startDay === endDay
      ? `${fmtDay(startDay)} · todo el día`
      : `${fmtDay(startDay)} – ${fmtDay(endDay)}`
    : `${fmtDay(startDay)} · ${timeOf(item.start)}${item.end ? ` – ${timeOf(item.end)}` : ""}`;

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <ConfirmDelete title="Eliminar evento" open={confirming} onClose={() => setConfirming(false)}
        detail={item.source === "google" ? "También se eliminará de Google Calendar. Mantén pulsado para confirmar." : undefined}
        onConfirm={() => startDelete(async () => {
          const r = await deleteCalendarItem(item.id);
          if (r.error) return setError(r.error);
          onClose();
          router.refresh();
        })} />
      <DialogContent title={editing ? "Editar evento" : item.title} description={SOURCE[item.source] + (item.account ? ` · ${item.account}` : "")} className="max-w-lg">
        {!editing ? (
          <div className="grid gap-3 text-[13px]">
            <p className="flex items-center gap-2">
              <CalendarDays className="size-4 text-muted-foreground" /> {when}
            </p>
            {item.location && (
              <p className="flex items-center gap-2 break-all">
                <MapPin className="size-4 shrink-0 text-muted-foreground" />
                {/^https?:\/\//.test(item.location) ? (
                  <a href={item.location} target="_blank" rel="noreferrer" className="underline">
                    {item.location}
                  </a>
                ) : (
                  item.location
                )}
              </p>
            )}
            {item.notes && <p className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/40 p-2 text-xs text-muted-foreground">{stripHtml(item.notes)}</p>}
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {item.editable && (
                <Button size="sm" onClick={() => setEditing(true)}>
                  <Pencil /> Editar
                </Button>
              )}
              {item.href && !item.href.startsWith("http") && (
                <Button asChild size="sm" variant="outline">
                  <Link href={item.href} onClick={onClose}>
                    {item.source === "task" ? "Abrir tarea" : item.source === "invoice" ? "Abrir factura" : "Abrir proyecto"}
                  </Link>
                </Button>
              )}
              {item.externalUrl && (
                <Button asChild size="sm" variant="ghost">
                  <a href={item.externalUrl} target="_blank" rel="noreferrer">
                    <ExternalLink /> Google Calendar
                  </a>
                </Button>
              )}
              {item.editable && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-destructive"
                  disabled={deleting}
                  onClick={() => setConfirming(true)}
                >
                  {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />} Borrar
                </Button>
              )}
            </div>
          </div>
        ) : (
          <form action={action} className="grid gap-3">
            <input type="hidden" name="itemId" value={item.id} />
            <Field label="Título">
              <Input name="title" defaultValue={item.title} required autoFocus />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <EventPeriod start={startDay} end={endDay} />
            </div>
            {!allDay && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Hora inicio">
                  <Input type="time" name="start" defaultValue={item.allDay ? "09:00" : hhmm(item.start)} />
                </Field>
                <Field label="Hora fin">
                  <Input type="time" name="end" defaultValue={item.allDay || !item.end ? "10:00" : hhmm(item.end)} />
                </Field>
              </div>
            )}
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> Todo el día
            </label>
            <Field label="Lugar o enlace">
              <Input name="location" defaultValue={item.location ?? ""} />
            </Field>
            <Field label="Notas">
              <Textarea name="notes" rows={3} defaultValue={item.notes ? stripHtml(item.notes) : ""} />
            </Field>
            {item.source === "matrix" && projects.length > 0 && (
              <Field label="Proyecto">
                <Select name="projectId" defaultValue={item.projectId ?? ""}>
                  <option value="">Ninguno</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <FormError>{state?.error}</FormError>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
              <SubmitButton>Guardar</SubmitButton>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function fmtDay(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("es-DO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function stripHtml(s: string) {
  return s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}
