"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import { Add01Icon, ArrowLeft02Icon, Cancel01Icon, Clock01Icon, Delete02Icon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { Icon as Glyph } from "../../lib/icons";
import { Clock, MapPin, Pencil } from "./month-calendar-icons";
import { Avatar } from "../../avatar/avatar";
import { Button } from "../../button/button";
import { Checkbox } from "../../checkbox/checkbox";
import { CopyButton } from "../../copy-button/copy-button";
import { Input } from "../../input/input";
import SegmentedControl from "../../segmented-control/segmented-control";
import { Select } from "../../select/select";
import { Textarea } from "../../textarea/textarea";
import type { CalendarEvent, CalendarRsvp } from "./month-calendar-data";
import { CalendarGlyph, VideoMark, videoName } from "./month-calendar-parts";
import { addDays, between, bookedMinutes, clock, cx, duration, endOf, formatDuration, lastDay, minutes, rsvpLabel, useEdgeFade } from "./month-calendar-utils";
import type { CalendarKit } from "./month-calendar-utils";
import styles from "./month-calendar.module.css";

/** The panel frame: a fixed head, a scroller with edge fades and no scrollbar, and an optional foot. */
function Pane({ head, foot, children, label }: { head: ReactNode; foot?: ReactNode; children: ReactNode; label: string }) {
  const scroller = useEdgeFade<HTMLDivElement>();
  return <section className={styles.pane} aria-label={label}>
    <div className={styles.paneHead}>{head}</div>
    <div ref={scroller} className={styles.paneScroll} data-fade="y">{children}</div>
    {foot && <div className={styles.paneFoot}>{foot}</div>}
  </section>;
}

/* ------------------------------------------------------------------------------------------------------------------
 * Day
 * ---------------------------------------------------------------------------------------------------------------- */

const DAY_START = 7 * 60, DAY_END = 22 * 60;
const WORK_START = 9 * 60, WORK_END = 18 * 60;
/** The sample's clock, so "now" on today is stable in screenshots. */
const SAMPLE_NOW = 10 * 60 + 20;

export function DayPanel({ kit, day, events, matches, onOpen, onCreate, onBlock }: {
  kit: CalendarKit; day: string; events: CalendarEvent[]; matches: (event: CalendarEvent) => boolean;
  onOpen: (event: CalendarEvent, node: HTMLElement) => void; onCreate: (day: string) => void; onBlock: (day: string, from: number, to: number) => void;
}) {
  const allDay = events.filter(event => !event.time);
  const timed = events.filter(event => event.time).sort((a, b) => a.time!.localeCompare(b.time!));
  const booked = bookedMinutes(timed);
  const isToday = day === kit.today;

  /* Free gaps of an hour or more inside working hours, offered as focus time. */
  const rows: ({ kind: "event"; event: CalendarEvent } | { kind: "gap"; from: number; to: number })[] = [];
  let cursor = WORK_START;
  const busy = timed.filter(event => event.rsvp !== "no");
  for (const event of timed) {
    const from = minutes(event.time!);
    if (from - cursor >= 60 && from <= WORK_END && busy.includes(event)) rows.push({ kind: "gap", from: cursor, to: Math.min(from, WORK_END) });
    rows.push({ kind: "event", event });
    if (busy.includes(event)) cursor = Math.max(cursor, minutes(endOf(event)!));
  }
  if (WORK_END - cursor >= 60) rows.push({ kind: "gap", from: cursor, to: WORK_END });
  const free = rows.reduce((sum, row) => row.kind === "gap" ? sum + row.to - row.from : sum, 0);

  return <Pane label={`Agenda del ${kit.date(day, "long")}`}
    head={<div className={styles.dayHead}>
      <div className={styles.dayTitleRow}>
        <h3 className={styles.paneTitle}>{kit.date(day, "long")}</h3>
        {isToday && <span className="v2-badge" data-tone="blue">Hoy</span>}
      </div>
      <p className={styles.paneMeta}>{events.length ? `${events.length} ${events.length === 1 ? "event" : "events"} · ${formatDuration(booked)} booked` : "Nada programado"}{free ? ` · ${formatDuration(free)} free` : ""}</p>
      <DayStrip kit={kit} events={timed} now={isToday ? SAMPLE_NOW : undefined} />
    </div>}
    foot={<Button variant="secondary" data-ss-action="" size="sm" className={styles.footButton} onClick={() => onCreate(day)}><Glyph icon={Add01Icon} />Nuevo evento el {kit.date(day, "day")}</Button>}>
    {allDay.length > 0 && <div className={styles.group}>
      <p className={styles.groupLabel}>Todo el día</p>
      <ul className={styles.allDayList}>{allDay.map(event => {
        const days = lastDay(event) !== event.start ? `${kit.date(event.start, "day")} to ${kit.date(lastDay(event), "day")}` : "Todo el día";
        return <li key={event.id}><button type="button" className={styles.allDayRow} data-dim={!matches(event) || undefined} style={{ "--event": kit.colorOf(event) } as CSSProperties} onClick={click => onOpen(event, click.currentTarget)}>
          <CalendarGlyph kit={kit} calendarId={event.calendarId} />
          <span className={styles.allDayTitle}>{event.title}</span><span className={styles.allDayMeta}>{days}</span>
        </button></li>;
      })}</ul>
    </div>}
    {timed.length > 0 || rows.length > 0 ? <div className={styles.group}>
      <p className={styles.groupLabel}>Agenda</p>
      <ul className={styles.rows}>{rows.map(row => row.kind === "gap"
        ? <li key={`gap-${row.from}`} className={styles.gap}>
          <span className={styles.gapText}>Free {kit.time(clock(row.from))} to {kit.time(clock(row.to))}</span>
          <Button variant="ghost" size="sm" className={styles.gapAction} onClick={() => onBlock(day, row.from, Math.min(row.to, row.from + 120))}>Reservar tiempo de foco</Button>
        </li>
        : <li key={row.event.id}><EventRow kit={kit} event={row.event} dim={!matches(row.event)} onOpen={onOpen} /></li>)}</ul>
    </div> : null}
    {!events.length && <div className={styles.emptyDay}>
      <p className={styles.emptyTitle}>Día libre</p>
      <p className={styles.emptyBody}>Arrastra sobre varios días del mes para planificar algo más largo.</p>
    </div>}
  </Pane>;
}

/** One timed event: time on the left, the calendar's icon, title and context on the right. */
export function EventRow({ kit, event, dim, onOpen, showDate }: { kit: CalendarKit; event: CalendarEvent; dim?: boolean; onOpen: (event: CalendarEvent, node: HTMLElement) => void; showDate?: boolean }) {
  return <button type="button" className={styles.row} data-dim={dim || undefined} data-pending={event.rsvp === "pending" || undefined} data-declined={event.rsvp === "no" || undefined}
    onClick={click => onOpen(event, click.currentTarget)}>
    <span className={styles.rowTime}>
      {event.time ? <><span>{kit.time(event.time)}</span><span className={styles.rowEnd}>{formatDuration(duration(event))}</span></> : <span>Todo el día</span>}
    </span>
    <CalendarGlyph kit={kit} calendarId={event.calendarId} className={styles.rowGlyph} />
    <span className={styles.rowBody}>
      <span className={styles.rowTitle}>{event.title}</span>
      <span className={styles.rowMeta}>
        {showDate && <span>{kit.date(event.start, "short")}</span>}
        {event.video && <span className={styles.rowVideo}><VideoMark provider={event.video.provider} size={14} />{videoName[event.video.provider]}</span>}
        {!event.video && event.location && <span className={styles.rowPlace}>{event.location}</span>}
        {event.rsvp === "pending" && <span>Esperando tu respuesta</span>}
        {event.rsvp === "no" && <span>Rechazado</span>}
      </span>
    </span>
  </button>;
}

/** The day at a glance: busy blocks between 7:00 and 22:00, with a marker for now on today. */
function DayStrip({ kit, events, now }: { kit: CalendarKit; events: CalendarEvent[]; now?: number }) {
  const at = (value: number) => `${((Math.min(Math.max(value, DAY_START), DAY_END) - DAY_START) / (DAY_END - DAY_START)) * 100}%`;
  return <div className={styles.strip} aria-hidden="true">
    <div className={styles.stripTrack}>
      {events.filter(event => event.rsvp !== "no").map(event => {
        const from = minutes(event.time!), to = minutes(endOf(event)!);
        return <span key={event.id} className={styles.stripBlock} data-pending={event.rsvp === "pending" || undefined}
          style={{ left: at(from), width: `calc(${at(to)} - ${at(from)})`, "--event": kit.colorOf(event) } as CSSProperties} />;
      })}
      {now !== undefined && <span className={styles.stripNow} style={{ left: at(now) }} />}
    </div>
    <div className={styles.stripHours}>{[8, 12, 16, 20].map(hour => <span key={hour} style={{ left: at(hour * 60) }}>{kit.shortTime(clock(hour * 60))}</span>)}</div>
  </div>;
}

/* ------------------------------------------------------------------------------------------------------------------
 * Event
 * ---------------------------------------------------------------------------------------------------------------- */

const rsvpOptions = [{ value: "yes", label: "Voy" }, { value: "maybe", label: "Quizás" }, { value: "no", label: "No" }];

export function EventPanel({ kit, event, backLabel, onBack, onEdit, onDelete, onRsvp, onCalendar }: {
  kit: CalendarKit; event: CalendarEvent; backLabel: string; onBack: () => void; onEdit?: (event: CalendarEvent) => void; onDelete: (event: CalendarEvent) => void;
  onRsvp: (event: CalendarEvent, rsvp: CalendarRsvp) => void; onCalendar: (event: CalendarEvent, calendarId: string) => void;
}) {
  const organizer = event.organizer ? kit.person(event.organizer) : undefined;
  const invited = Boolean(event.organizer && event.organizer !== kit.meId);
  const guests = (event.attendees ?? []).map(attendee => ({ person: kit.person(attendee.id), status: attendee.id === kit.meId && invited ? event.rsvp ?? "yes" : attendee.status ?? "yes" }));
  const going = guests.filter(guest => guest.status === "yes").length;

  return <Pane label={event.title}
    head={<div className={styles.eventTop}>
      <Button variant="ghost" size="sm" className={styles.back} onClick={onBack}><Glyph icon={ArrowLeft02Icon} />{backLabel}</Button>
      <span className={styles.eventTools}>
        {onEdit && <Button variant="secondary" data-ss-action="" size="sm" onClick={() => onEdit(event)} aria-keyshortcuts="E"><Pencil />Editar</Button>}
        <Button variant="ghost" size="sm" className={styles.iconAction} aria-label={`Borrar ${event.title}`} onClick={() => onDelete(event)}><Glyph icon={Delete02Icon} /></Button>
      </span>
    </div>}>
    <div className={styles.eventHead}>
      <h3 className={styles.eventTitle}><CalendarGlyph kit={kit} calendarId={event.calendarId} className={styles.eventGlyph} />{event.title}</h3>
      <p className={styles.eventWhen}>{kit.span(event)}</p>
    </div>

    <dl className={styles.facts}>
      {event.time && <div className={styles.fact}><dt><Clock size={16} aria-label="Duración" /></dt><dd>{formatDuration(duration(event))} · ends {kit.time(endOf(event)!)}</dd></div>}
      {event.location && <div className={styles.fact}><dt><MapPin size={16} aria-label="Lugar" /></dt><dd>{event.location}</dd></div>}
      {event.video && <div className={styles.fact}><dt><VideoMark provider={event.video.provider} /><span className={styles.srOnly}>Videollamada</span></dt><dd className={styles.videoFact}>
        <span className={styles.videoName}>{videoName[event.video.provider]}<span className={styles.videoUrl}>{event.video.url.replace("https://", "")}</span></span>
        <CopyButton value={event.video.url} label="Copiar enlace" className={styles.copy} />
      </dd></div>}
    </dl>

    {invited && <div className={styles.group}>
      <p className={styles.groupLabel}>{event.rsvp === "pending" ? `${organizer?.name ?? "Alguien"} invited you` : "Tu respuesta"}</p>
      <SegmentedControl fullWidth label="Tu respuesta" options={rsvpOptions} value={event.rsvp === "pending" ? "" : event.rsvp ?? ""} onValueChange={value => onRsvp(event, value as CalendarRsvp)} />
    </div>}

    {guests.length > 0 && <div className={styles.group}>
      <p className={styles.groupLabel}><Glyph icon={UserGroupIcon} />{guests.length} guests · {going} going</p>
      <ul className={styles.guests}>{guests.map(({ person, status }) => <li key={person.id} className={styles.guest}>
        <Avatar name={person.name} src={person.avatar} size="sm" aria-hidden="true" />
        <span className={styles.guestText}><span className={styles.guestName}>{person.name}{person.id === kit.meId ? " (you)" : ""}</span>{person.id === event.organizer && <span className={styles.guestRole}>Organiza</span>}</span>
        <span className={cx(styles.guestStatus, "v2-badge")} data-tone={status === "yes" ? "green" : status === "no" ? "red" : "amber"} data-status={status}>{rsvpLabel[status]}</span>
      </li>)}</ul>
    </div>}

    {event.notes && <div className={styles.group}><p className={styles.groupLabel}>Notas</p><p className={styles.notes}>{event.notes}</p></div>}

    <div className={cx(styles.group, styles.quietLabel)}>
      <Select label="Calendario" options={kit.calendars.map(calendar => ({ value: calendar.id, label: calendar.name }))} value={event.calendarId} onValueChange={id => onCalendar(event, id)} />
    </div>
  </Pane>;
}

/* ------------------------------------------------------------------------------------------------------------------
 * Create
 * ---------------------------------------------------------------------------------------------------------------- */

/**
 * New and edit share one form. With `event` it edits that event in place (guests keep their replies, the call keeps its
 * link); with `editable` the dates and notes become fields too, so an event can move to any day from here.
 */
export function CreatePanel({ kit, start: startProp, end: endProp, event: editing, editable = false, onCancel, onSave }: {
  kit: CalendarKit; start: string; end: string; event?: CalendarEvent; editable?: boolean; onCancel: () => void; onSave: (event: CalendarEvent) => Promise<void> | void;
}) {
  const [start, setStart] = useState(editing?.start ?? startProp);
  const [end, setEnd] = useState(editing ? lastDay(editing) : endProp);
  const multi = start !== end;
  const [title, setTitle] = useState(editing?.title ?? "");
  const [calendarId, setCalendarId] = useState(editing?.calendarId ?? kit.calendars[0]?.id ?? "");
  const [allDay, setAllDay] = useState(editing ? !editing.time : multi);
  const [from, setFrom] = useState(editing?.time ?? "10:00");
  const [to, setTo] = useState(editing?.time ? endOf(editing)! : "11:00");
  const [location, setLocation] = useState(editing?.location ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [call, setCall] = useState(Boolean(editing?.video));
  const [guests, setGuests] = useState<string[]>(() => (editing?.attendees ?? []).map(attendee => attendee.id).filter(id => id !== kit.meId && id !== editing?.organizer));
  const [error, setError] = useState<{ field: "title" | "time" | "date" | "form"; text: string }>();
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => { const frame = requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true })); return () => cancelAnimationFrame(frame); }, []);
  const teammates = kit.people.filter(person => person.id !== kit.meId && person.id !== editing?.organizer).slice(0, 7);
  const heading = editing ? "Editar evento" : "Nuevo evento";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError({ field: "title", text: "Ponle un título" }); titleRef.current?.focus(); return; }
    if (end < start) { setError({ field: "date", text: "Debe terminar el mismo día o después" }); return; }
    if (!allDay && to <= from) { setError({ field: "time", text: "Debe terminar después de empezar" }); return; }
    const kept = new Map((editing?.attendees ?? []).map(attendee => [attendee.id, attendee]));
    const host = editing?.organizer ?? kit.meId;
    const attendees = guests.length || (editing?.organizer && editing.organizer !== kit.meId)
      ? [...(editing?.attendees ?? [{ id: kit.meId, status: "yes" as const }]).filter(attendee => attendee.id === kit.meId || attendee.id === host), ...guests.map(guest => kept.get(guest) ?? { id: guest, status: "pending" as const })]
      : undefined;
    setBusy(true);
    try {
      await onSave({
        ...editing,
        id: editing?.id ?? `new-${Date.now().toString(36)}`, title: title.trim(), calendarId, start, end: multi ? end : undefined,
        time: allDay ? undefined : from, endTime: allDay ? undefined : to, location: location.trim() || undefined,
        notes: editable ? notes.trim() || undefined : editing?.notes,
        organizer: attendees ? host : undefined, attendees,
        video: call ? editing?.video ?? { provider: "zoom", url: `https://zoom.us/j/8${String(Date.now()).slice(-10)}` } : undefined,
      });
      if (editing) setBusy(false);
    } catch (reason) { setError({ field: "form", text: reason instanceof Error ? reason.message : "No se pudo guardar el evento" }); setBusy(false); }
  };

  return <form className={styles.form} onSubmit={submit} noValidate aria-label={heading}
    onKeyDown={event => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); event.currentTarget.requestSubmit(); } else if (event.key === "Escape" && editable) { event.preventDefault(); event.stopPropagation(); onCancel(); } }}>
    <Pane label={heading}
      head={<div className={styles.eventTop}>
        <h3 className={styles.paneTitle}>{heading}</h3>
        <Button variant="ghost" size="sm" className={styles.iconAction} aria-label="Cancelar" onClick={onCancel}><Glyph icon={Cancel01Icon} /></Button>
      </div>}
      foot={<div className={styles.formActions}>
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancelar</Button>
        <Button data-variant="primary" variant="primary" size="sm" type="submit" loading={busy} aria-keyshortcuts="Meta+Enter">{editing ? "Guardar cambios" : "Guardar evento"}</Button>
      </div>}>
      <div className={styles.formBody}>
        <Input ref={titleRef} label="Título" value={title} placeholder="Ponle un título" error={error?.field === "title" ? error.text : undefined}
          onChange={event => { setTitle(event.target.value); setError(undefined); }} />
        <div className={styles.field}>
          {editable
            ? <div className={styles.times}>
              <Input type="date" label="Empieza el" value={start} required onChange={event => { const next = event.target.value; if (!next) return; setError(undefined); setEnd(current => addDays(next, Math.max(0, between(start, current)))); setStart(next); }} />
              <Input type="date" label="Termina el" value={end} min={start} required error={error?.field === "date" ? error.text : undefined} onChange={event => { if (event.target.value) { setEnd(event.target.value); setError(undefined); } }} />
            </div>
            : <p className={styles.fieldWhen}><Glyph icon={Clock01Icon} />{multi ? `${kit.date(start, "short")} to ${kit.date(end, "short")}` : kit.date(start, "long")}</p>}
          <div className={styles.checkRow}><Checkbox label="Todo el día" checked={allDay} onCheckedChange={value => { setAllDay(value === true); setError(undefined); }} /></div>
          <div className={styles.times} data-off={allDay || undefined}>
            <Input type="time" label="Empieza" value={from} disabled={allDay} onChange={event => { setFrom(event.target.value); setError(undefined); if (event.target.value >= to) setTo(clock(Math.min(minutes(event.target.value) + 60, 23 * 60 + 45))); }} />
            <Input type="time" label="Termina" value={to} disabled={allDay} error={error?.field === "time" ? error.text : undefined} onChange={event => { setTo(event.target.value); setError(undefined); }} />
          </div>
        </div>
        <Input label="Lugar" value={location} placeholder="Sala, dirección o enlace" onChange={event => setLocation(event.target.value)} />
        <div className={styles.checkRow}><Checkbox label="Añadir enlace de Zoom" description="Los invitados reciben el enlace" checked={call} onCheckedChange={value => setCall(value === true)} /></div>
        <div className={styles.field}>
          <span className={styles.fieldLabel} id="month-calendar-guests">Invitados</span>
          <div className={styles.guestPicker} role="group" aria-labelledby="month-calendar-guests">{teammates.map(person => { const on = guests.includes(person.id); return <button key={person.id} type="button" className={styles.guestToggle} aria-pressed={on} aria-label={person.name}
            onClick={() => setGuests(list => on ? list.filter(item => item !== person.id) : [...list, person.id])}>
            <Avatar name={person.name} src={person.avatar} size="sm" aria-hidden="true" className={styles.guestFace} />
          </button>; })}</div>
          <span className={styles.fieldHint}>{guests.length ? `${guests.map(guest => kit.person(guest).name.split(" ")[0]).join(", ")} ${editing ? "invited" : "will get an invite"}` : "Invita a alguien o déjalo para ti"}</span>
        </div>
        <Select label="Calendario" options={kit.calendars.map(calendar => ({ value: calendar.id, label: calendar.name }))} value={calendarId} onValueChange={setCalendarId} />
        {editable && <Textarea label="Notas" value={notes} rows={3} placeholder="Agenda, enlaces, lo que deban saber" className={styles.notesField} onChange={event => setNotes(event.target.value)} />}
        <p className={styles.error} data-on={error?.field === "form" ? "" : undefined} role="alert">{error?.field === "form" ? error.text : ""}</p>
      </div>
    </Pane>
  </form>;
}
