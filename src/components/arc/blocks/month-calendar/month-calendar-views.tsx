"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Calendar03Icon, InboxIcon } from "@hugeicons/core-free-icons";
import { Icon as Glyph } from "../../lib/icons";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import { Avatar } from "../../avatar/avatar";
import { AvatarGroup } from "../../avatar-group/avatar-group";
import { Button } from "../../button/button";
import type { CalendarEvent, CalendarRsvp } from "./month-calendar-data";
import { EventRow } from "./month-calendar-panel";
import { CalendarGlyph, VideoMark, videoName } from "./month-calendar-parts";
import { addDays, byStart, covers, useEdgeFade } from "./month-calendar-utils";
import type { CalendarKit } from "./month-calendar-utils";
import styles from "./month-calendar.module.css";

const instant = { duration: 0 };

export function UpcomingView({ kit, events, matches, filtered, onOpen, onClear }: {
  kit: CalendarKit; events: CalendarEvent[]; matches: (event: CalendarEvent) => boolean; filtered: boolean;
  onOpen: (event: CalendarEvent, node: HTMLElement) => void; onClear: () => void;
}) {
  const scroller = useEdgeFade<HTMLDivElement>();
  const days = Array.from({ length: 28 }, (_, index) => addDays(kit.today, index));
  const groups = days.map(day => ({ day, list: events.filter(event => covers(event, day) && matches(event)).sort(byStart) })).filter(group => group.list.length);
  const label = (day: string) => day === kit.today ? "Hoy" : day === addDays(kit.today, 1) ? "Mañana" : kit.date(day, "short");
  return <div ref={scroller} className={styles.listPage} data-fade="y">
    <div className={styles.listInner}>
      {groups.length ? groups.map(group => <section key={group.day} className={styles.listGroup} aria-label={kit.date(group.day, "long")}>
        <h3 className={styles.listDay}><span>{label(group.day)}</span>{group.day === kit.today || group.day === addDays(kit.today, 1) ? <span className={styles.listDate}>{kit.date(group.day, "day")}</span> : null}</h3>
        <ul className={styles.rows}>{group.list.map(event => <li key={event.id}><EventRow kit={kit} event={event} onOpen={onOpen} /></li>)}</ul>
      </section>) : <div className={styles.notice}>
        <Glyph icon={Calendar03Icon} size={20} className={styles.noticeIcon} />
        <p className={styles.noticeTitle}>Nada en las próximas cuatro semanas</p>
        <p className={styles.noticeBody}>{filtered ? "Los filtros ocultan todos los eventos. Quítalos para ver la agenda completa." : "Los eventos que añadas salen aquí, los más próximos primero."}</p>
        {filtered && <Button variant="secondary" data-ss-action="" size="sm" onClick={onClear}>Quitar filtros</Button>}
      </div>}
    </div>
  </div>;
}

export function InvitationsView({ kit, invites, onReply, onView, onBack }: {
  kit: CalendarKit; invites: CalendarEvent[]; onReply: (event: CalendarEvent, rsvp: CalendarRsvp) => void; onView: (event: CalendarEvent) => void; onBack: () => void;
}) {
  const reduced = useReducedMotion();
  const scroller = useEdgeFade<HTMLDivElement>();
  const fold = reduced ? instant : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.exit } };
  return <div ref={scroller} className={styles.listPage} data-fade="y">
    <div className={styles.listInner}>
      <AnimatePresence initial={false}>
        {invites.map(event => {
          const organizer = event.organizer ? kit.person(event.organizer) : undefined;
          const guests = (event.attendees ?? []).map(attendee => kit.person(attendee.id));
          return <motion.section key={event.id} className={styles.inviteFold} initial={false} exit={{ height: 0, opacity: 0 }} transition={fold} aria-label={event.title}>
            <div className={styles.invite}>
              <div className={styles.inviteFrom}>
                {organizer && <Avatar name={organizer.name} src={organizer.avatar} size="sm" aria-hidden="true" />}
                <p className={styles.inviteWho}><span className={styles.inviteName}>{organizer?.name ?? "Alguien"}</span> invited you</p>
                <span className={styles.inviteCal}><CalendarGlyph kit={kit} calendarId={event.calendarId} />{kit.calendar(event.calendarId)?.name}</span>
              </div>
              <div className={styles.inviteBody}>
                <h3 className={styles.inviteTitle}>{event.title}</h3>
                <p className={styles.inviteWhen}>{kit.span(event)}</p>
                <div className={styles.inviteMeta}>
                  {event.video && <span className={styles.rowVideo}><VideoMark provider={event.video.provider} size={14} />{videoName[event.video.provider]}</span>}
                  {event.location && <span>{event.location}</span>}
                  {guests.length > 0 && <span className={styles.inviteGuests}><AvatarGroup size="sm" max={4} label="Invitados" members={guests.map(person => ({ name: person.name, src: person.avatar }))} />{guests.length} guests</span>}
                </div>
                {event.notes && <p className={styles.inviteNotes}>{event.notes}</p>}
              </div>
              <div className={styles.inviteActions}>
                <Button data-variant="primary" variant="primary" size="sm" onClick={() => onReply(event, "yes")}>Aceptar</Button>
                <Button variant="secondary" data-ss-action="" size="sm" onClick={() => onReply(event, "maybe")}>Quizás</Button>
                <Button variant="ghost" size="sm" onClick={() => onReply(event, "no")}>Rechazar</Button>
                <Button variant="ghost" size="sm" className={styles.linkBtn} onClick={() => onView(event)}>Ver en el calendario</Button>
              </div>
            </div>
          </motion.section>;
        })}
      </AnimatePresence>
      {!invites.length && <div className={styles.notice}>
        <Glyph icon={InboxIcon} size={20} className={styles.noticeIcon} />
        <p className={styles.noticeTitle}>Estás al día</p>
        <p className={styles.noticeBody}>Las invitaciones nuevas esperan aquí hasta que respondas.</p>
        <Button variant="secondary" data-ss-action="" size="sm" onClick={onBack}>Volver al calendario</Button>
      </div>}
    </div>
  </div>;
}
