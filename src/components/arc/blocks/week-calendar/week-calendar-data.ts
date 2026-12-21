import type { ComponentType } from "react";

export type CalendarResponse = "pending" | "yes" | "maybe" | "no";

export interface CalendarAttendee {
  name: string;
  /** Portrait URL. Initials show when it is missing. */
  avatar?: string;
  email?: string;
  /** Their answer to the invite. */
  status?: CalendarResponse;
}

export interface CalendarConference {
  provider: "meet" | "zoom" | "phone";
  /** The link or number people join with. */
  url: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  /** Exclusive. For an all day event this is midnight after the last day. */
  end: Date;
  calendarId: string;
  allDay?: boolean;
  location?: string;
  attendees?: CalendarAttendee[];
  /** Your answer when someone else invited you. "pending" draws the event as an outline until you reply. */
  rsvp?: CalendarResponse;
  organizer?: CalendarAttendee;
  conference?: CalendarConference;
  description?: string;
  /** Matrix: dónde abrir el elemento (tarea, hito, cobro o proyecto). */
  href?: string;
  /** Matrix: texto del enlace, como «Abrir la tarea». */
  hrefLabel?: string;
}

/** Built in hues follow Arc's categorical tones in light and dark; any CSS color works too. */
export type CalendarColor = "blue" | "sky" | "green" | "violet" | "orchid" | "amber" | "rose" | "teal" | (string & {});

export interface CalendarSource {
  id: string;
  name: string;
  color: CalendarColor;
  /** Start hidden. People can still turn it on from the calendar list. */
  hidden?: boolean;
  /** Groups calendars in the list, such as an email address, "iCloud" or "People". */
  account?: string;
  /** A portrait for a person's calendar. */
  avatar?: string;
  /** A 16px icon that marks the calendar in pickers and lists, tinted with its color. Defaults to a calendar glyph. */
  icon?: ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>;
  /** Someone else's calendar: shown and toggled, but new events never go to it and its events are view only. */
  readOnly?: boolean;
}

