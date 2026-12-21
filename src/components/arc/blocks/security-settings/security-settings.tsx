"use client";

/**
 * Bloque Pro «Security settings» de Arc, adaptado a Matrix: el alta de 2FA vive en /2fa/configurar
 * (bloque «Two-factor setup»), así que aquí quedan la contraseña y las sesiones, conectadas a
 * acciones reales y partidas en piezas para el centro de ajustes.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Transition, Variants } from "motion/react";
import { Check, Laptop, LogOut, Monitor, Smartphone, Tablet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "../../badge/badge";
import { Button } from "../../button/button";
import { Checkbox } from "../../checkbox/checkbox";
import { HoldToConfirm } from "../../hold-to-confirm/hold-to-confirm";
import { PasswordField } from "../../password-field/password-field";
import { PasswordStrength, createPasswordRules, estimateStrength, type PasswordStrengthMessagesInput } from "../../password-strength/password-strength";
import { motionTokens } from "../../lib/motion-tokens";
import styles from "./security-settings.module.css";

export type SessionKind = "laptop" | "phone" | "desktop" | "tablet";
export type SecuritySession = { id: string; device: string; client: string; place: string; seen: string; kind: SessionKind; current?: boolean; flag?: string };
type Wave = Record<string, number>;

const ICONS: Record<SessionKind, LucideIcon> = { laptop: Laptop, phone: Smartphone, desktop: Monitor, tablet: Tablet };
const { spring, duration, blur, stagger } = motionTokens;
const MIN_PASSWORD = 12;

export const passwordRules = createPasswordRules({
  minLength: MIN_PASSWORD,
  labels: { length: (n) => `Al menos ${n} caracteres`, case: "Mayúsculas y minúsculas", number: "Al menos un número", symbol: "Al menos un símbolo" },
});
const strengthMessages: PasswordStrengthMessagesInput = {
  levels: { tooShort: "Muy corta", weak: "Débil", fair: "Regular", good: "Buena", strong: "Fuerte" },
  showPassword: "Mostrar contraseña",
  meterLabel: "Fuerza de la contraseña",
  noPassword: "Sin contraseña todavía",
  rulesLabel: "Requisitos de la contraseña",
  ruleMet: ", cumplido",
  ruleNotMet: ", sin cumplir",
  remainingPrefix: "faltan",
  remainingSuffix: "",
  summary: ({ label, met, total }) => `Fuerza: ${label}. ${met} de ${total} requisitos cumplidos.`,
};

type Bezier = [number, number, number, number];
const easeEnter = [...motionTokens.ease.enter] as Bezier;
const easeStandard = [...motionTokens.ease.standard] as Bezier;
const instant: Transition = { duration: 0 };

const rollVariants: Variants = {
  enter: (direction: number) => ({ opacity: 0, y: `${.5 * direction}em`, filter: `blur(${blur.subtle}px)` }),
  center: { opacity: 1, y: "0em", filter: "blur(0px)" },
  exit: (direction: number) => ({ opacity: 0, y: `${-.5 * direction}em`, filter: `blur(${blur.subtle}px)`, transition: { duration: duration.instant, ease: easeStandard } }),
};

function useHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, height] as const;
}

/** Opens and closes its own height and keeps following its content, so neighbours glide instead of jumping. */
function Collapse({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const [inner, height] = useHeight<HTMLDivElement>();
  return <motion.div className={[styles.collapse, className].filter(Boolean).join(" ")} initial={{ height: 0, opacity: 0 }} animate={{ height, opacity: 1 }}
    exit={{ height: 0, opacity: 0, transition: reduce ? instant : { height: spring.smooth, opacity: { duration: duration.fast, ease: easeStandard } } }}
    transition={reduce ? instant : { height: spring.smooth, opacity: { duration: duration.standard, ease: easeEnter } }}>
    <div ref={inner}>{children}</div>
  </motion.div>;
}

/** Changing copy rises in out of a small blur while the old line lifts away. Assistive tech reads the plain text. */
function Swap({ text }: { text: string }) {
  const reduce = useReducedMotion();
  return <span className={styles.swap}>
    <span className={styles.srOnly}>{text}</span>
    <span className={styles.swapTrack} aria-hidden="true"><AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={text} className={styles.swapText} initial={{ opacity: 0, y: "0.45em", filter: `blur(${blur.soft}px)` }} animate={{ opacity: 1, y: "0em", filter: "blur(0px)" }}
        exit={{ opacity: 0, y: "-0.35em", filter: `blur(${blur.subtle}px)`, transition: reduce ? instant : { duration: duration.fast, ease: easeStandard } }}
        transition={reduce ? instant : { duration: duration.standard, ease: easeEnter }}>{text}</motion.span>
    </AnimatePresence></span>
  </span>;
}

/** A count that rolls up or down with tabular digits, so the direction of the change reads at a glance. */
function Roll({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const [track, setTrack] = useState({ value, direction: 1 });
  if (track.value !== value) setTrack({ value, direction: value > track.value ? 1 : -1 });
  return <span className={styles.roll}>
    <span className={styles.srOnly}>{value}</span>
    <span className={styles.swapTrack} aria-hidden="true"><AnimatePresence mode="popLayout" initial={false} custom={track.direction}>
      <motion.span key={value} className={styles.swapText} custom={track.direction} variants={rollVariants} initial="enter" animate="center" exit="exit" transition={reduce ? instant : { y: spring.snappy, opacity: { duration: duration.fast }, filter: { duration: duration.fast } }}>{value}</motion.span>
    </AnimatePresence></span>
  </span>;
}


/** A session row closes its height on removal. Signing out of everything staggers the rows into a top to bottom wave. */
function SessionRow({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  const [inner, height] = useHeight<HTMLDivElement>();
  const variants: Variants = {
    exit: (wave?: Wave) => {
      const delay = (wave?.[id] ?? 0) * stagger.line;
      return reduce ? { height: 0, opacity: 0, transition: instant } : { height: 0, opacity: 0, x: -12, transition: { height: { ...spring.smooth, delay }, x: { ...spring.smooth, delay }, opacity: { duration: duration.standard, ease: easeStandard, delay } } };
    },
  };
  return <motion.li className={styles.session} variants={variants} initial={false} animate={{ height, opacity: 1, x: 0 }} exit="exit" transition={reduce ? instant : { height: spring.smooth }}>
    <div ref={inner}>{children}</div>
  </motion.li>;
}

function focusLater(read: () => HTMLElement | null | undefined) {
  requestAnimationFrame(() => requestAnimationFrame(() => { const node = read(); if (node?.isConnected) node.focus({ preventScroll: true }); }));
}

export type ChangePassword = (current: string, next: string, signOutOthers: boolean) => Promise<{ ok: true; signedOut: number } | { error: string; field: "current" | "new" }>;

/** Contraseña: estado, y un formulario que se despliega con medidor de fuerza y la opción de cerrar las demás sesiones. */
export function PasswordPanel({ hasPassword, changedLabel, otherSessions, onChangePassword, onDone }: {
  hasPassword: boolean;
  changedLabel: string;
  otherSessions: number;
  onChangePassword: ChangePassword;
  onDone?: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<{ field: "current" | "new"; text: string } | null>(null);
  const [status, setStatus] = useState(changedLabel);
  const [note, setNote] = useState("");
  const toggleRef = useRef<HTMLButtonElement>(null);
  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => { const pending = timers.current; return () => pending.forEach(window.clearTimeout); }, []);
  const [seenLabel, setSeenLabel] = useState(changedLabel);
  if (seenLabel !== changedLabel && state === "idle") { setSeenLabel(changedLabel); setStatus(changedLabel); }

  function toggle() {
    if (state !== "idle") return;
    if (open) { setOpen(false); setError(null); setNote("Cambio de contraseña cancelado"); return; }
    setOpen(true);
    focusLater(() => (hasPassword ? currentRef : newRef).current);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "idle") return;
    const fail = (field: "current" | "new", text: string) => { setError({ field, text }); (field === "current" ? currentRef : newRef).current?.focus(); };
    if (hasPassword && !current) return fail("current", "Escribe tu contraseña actual");
    if (!nextPassword) return fail("new", "Elige una contraseña nueva");
    if (hasPassword && nextPassword === current) return fail("new", "Usa una contraseña distinta de la actual");
    if (estimateStrength(nextPassword, passwordRules).level < 3) return fail("new", "Cumple al menos tres de los requisitos de abajo");
    setError(null);
    setState("saving");
    try {
      const r = await onChangePassword(current, nextPassword, signOutOthers);
      if ("error" in r) { setState("idle"); return fail(r.field, r.error); }
      setState("saved");
      setNote(r.signedOut ? `Contraseña guardada y ${r.signedOut === 1 ? "se cerró 1 sesión" : `se cerraron ${r.signedOut} sesiones`}` : "Contraseña guardada");
      timers.current.push(window.setTimeout(() => {
        setOpen(false); setState("idle"); setCurrent(""); setNextPassword(""); setSignOutOthers(false);
        setStatus("Cambiada ahora mismo");
        focusLater(() => toggleRef.current);
        onDone?.();
      }, 1400));
    } catch {
      setState("idle");
      fail("new", "No se pudo guardar. Inténtalo de nuevo.");
    }
  }

  return <div className={styles.panel}>
    <div className={styles.sectionHead}>
      <div className={styles.sectionText}><p><Swap text={status} /></p></div>
      <div className={styles.aside}>
        <Button ref={toggleRef} type="button" size="sm" variant={open ? "ghost" : "secondary"} disabled={state !== "idle"} aria-expanded={open} aria-controls={`${id}-form`} onClick={toggle}>
          {open ? "Cancelar" : hasPassword ? "Cambiar contraseña" : "Crear contraseña"}
        </Button>
      </div>
    </div>
    <AnimatePresence initial={false}>
      {open && <Collapse key="password-form">
        <form id={`${id}-form`} className={styles.pwForm} noValidate onSubmit={submit}>
          {hasPassword && <div>
            <PasswordField ref={currentRef} label="Contraseña actual" autoComplete="current-password" value={current} readOnly={state !== "idle"}
              aria-invalid={error?.field === "current" || undefined} aria-describedby={error?.field === "current" ? `${id}-current-error` : undefined}
              onChange={event => { setCurrent(event.target.value); if (error?.field === "current") setError(null); }} />
            <AnimatePresence initial={false}>
              {error?.field === "current" && <Collapse key="current-error"><p id={`${id}-current-error`} className={styles.fieldError} role="alert">{error.text}</p></Collapse>}
            </AnimatePresence>
          </div>}
          <PasswordStrength ref={newRef} label={hasPassword ? "Contraseña nueva" : "Contraseña"} autoComplete="new-password" value={nextPassword} readOnly={state !== "idle"}
            rules={passwordRules} messages={strengthMessages} error={error?.field === "new" ? error.text : undefined}
            onValueChange={value => { setNextPassword(value); if (error?.field === "new") setError(null); }} />
          <div className={styles.pwFoot}>
            <span className={styles.checkWrap}><Checkbox label="Cerrar las otras sesiones" checked={signOutOthers} disabled={!otherSessions || state !== "idle"} onCheckedChange={value => setSignOutOthers(value === true)} /></span>
            <Button type="submit" size="sm" loading={state === "saving"}>{state === "saved" ? <><Check size={16} strokeWidth={2} aria-hidden="true" />Contraseña guardada</> : "Guardar contraseña"}</Button>
          </div>
        </form>
      </Collapse>}
    </AnimatePresence>
    <p className={styles.srOnly} aria-live="polite">{note}</p>
  </div>;
}

/** Sesiones abiertas: cerrar una, o mantener pulsado para cerrar todas las demás en una ola de arriba abajo. */
export function SessionsPanel({ sessions: initial, onRevoke, onSignOutOthers, onDone }: {
  sessions: SecuritySession[];
  onRevoke: (id: string) => Promise<void>;
  onSignOutOthers: () => Promise<void>;
  onDone?: () => void;
}) {
  const id = useId();
  const [sessions, setSessions] = useState(initial);
  const [wave, setWave] = useState<Wave>({});
  const [holding, setHolding] = useState(false);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const headingRef = useRef<HTMLParagraphElement>(null);
  const revokeRefs = useRef(new Map<string, HTMLButtonElement>());
  const [seenInitial, setSeenInitial] = useState(initial);
  if (seenInitial !== initial) { setSeenInitial(initial); setSessions(initial); }
  const others = sessions.filter(session => !session.current);

  async function revoke(session: SecuritySession) {
    const index = others.findIndex(item => item.id === session.id);
    const neighbour = others[index + 1] ?? others[index - 1];
    setWave({}); setFailed(false);
    setSessions(list => list.filter(item => item.id !== session.id));
    setNote(`Se cerró la sesión de ${session.device}`);
    focusLater(() => (neighbour ? revokeRefs.current.get(neighbour.id) : null) ?? headingRef.current);
    try { await onRevoke(session.id); onDone?.(); } catch { setSessions(initial); setFailed(true); }
  }

  async function signOutAll() {
    const leaving = others;
    if (!leaving.length) return;
    setWave(Object.fromEntries(leaving.map((session, index) => [session.id, index])));
    setSessions(list => list.filter(session => session.current));
    setHolding(false); setFailed(false);
    setNote(leaving.length === 1 ? "Se cerró 1 sesión" : `Se cerraron ${leaving.length} sesiones`);
    focusLater(() => headingRef.current);
    try { await onSignOutOthers(); onDone?.(); } catch { setSessions(initial); setFailed(true); }
  }

  return <div className={styles.panel}>
    <p ref={headingRef} tabIndex={-1} className={styles.muted} id={`${id}-count`}>
      <span className={styles.count}><Roll value={sessions.length} /></span> {sessions.length === 1 ? "dispositivo conectado" : "dispositivos conectados"}
    </p>
    <ul className={styles.sessions} aria-labelledby={`${id}-count`}>
      <AnimatePresence initial={false} custom={wave}>
        {sessions.map(session => {
          const Icon = ICONS[session.kind];
          return <SessionRow key={session.id} id={session.id}>
            <div className={styles.sessionInner}>
              <Icon className={styles.deviceIcon} size={16} strokeWidth={1.5} aria-hidden="true" />
              <div className={styles.sessionText}>
                <span className={styles.sessionName}>{session.device}{session.current && <Badge size="sm" tone="success">Este dispositivo</Badge>}{session.flag && <Badge size="sm" tone="warning">{session.flag}</Badge>}</span>
                <span className={styles.sessionMeta}>{session.client} · {session.place} · {session.seen}</span>
              </div>
              {!session.current && <Button ref={node => { if (node) revokeRefs.current.set(session.id, node); else revokeRefs.current.delete(session.id); }} type="button" variant="ghost" size="sm"
                aria-label={`Cerrar la sesión de ${session.device}`} onClick={() => revoke(session)}>Cerrar</Button>}
            </div>
          </SessionRow>;
        })}
      </AnimatePresence>
    </ul>
    {failed && <p className={styles.fieldError} role="alert">No se pudo cerrar la sesión. Inténtalo de nuevo.</p>}
    <AnimatePresence initial={false}>
      {others.length ? <Collapse key="sign-out-all">
        <div className={styles.sessionsFoot}>
          <p className={styles.muted}><Swap text={holding ? `Sigue pulsando para cerrar ${others.length === 1 ? "1 sesión" : `${others.length} sesiones`}` : "Este dispositivo sigue conectado"} /></p>
          <HoldToConfirm className={styles.hold} label="Cerrar las otras sesiones" confirmedLabel="Cerradas" icon={<LogOut size={16} strokeWidth={1.75} aria-hidden="true" />} onHoldChange={setHolding} onConfirm={() => { void signOutAll(); }} />
        </div>
      </Collapse> : <Collapse key="alone"><p className={styles.alone}>Solo este dispositivo tiene la sesión abierta.</p></Collapse>}
    </AnimatePresence>
    <p className={styles.srOnly} aria-live="polite">{note}</p>
  </div>;
}
