"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, useReducedMotion } from "motion/react";
import type { AnimationPlaybackControls, MotionValue, TargetAndTransition } from "motion/react";
import { ChevronDown, Plus, TriangleAlert } from "lucide-react";
import { Avatar } from "../../avatar/avatar";
import { Badge } from "../../badge/badge";
import { Button } from "../../button/button";
import { CopyButton } from "../../copy-button/copy-button";
import { HoldToConfirm } from "../../hold-to-confirm/hold-to-confirm";
import { Input } from "../../input/input";
import SegmentedControl from "../../segmented-control/segmented-control";
import { Select } from "../../select/select";
import { motionTokens } from "../../lib/motion-tokens";
import styles from "./api-keys.module.css";

/**
 * Llaves de la API de Matrix (adaptado del bloque Pro «API keys» de Arc). «Crear llave» se despliega en su formulario y el secreto
 * se ve una sola vez. Revocar es mantener pulsado: la fila se tacha y se pliega. Los datos y las acciones vienen de Matrix.
 */

export type ApiKeyScope = "read" | "write";
export type ApiKeyPerson = { name: string; photo?: string };
export type ApiKeyRow = { id: string; name: string; prefix: string; scope: ApiKeyScope; project?: string; created: string; used: string; expires?: string; idle?: string; owner: ApiKeyPerson };
export type ApiKeyDraft = { name: string; scope: ApiKeyScope; projectId: string | null; days: number };
export type ApiKeyCreated = { secret: string; key: ApiKeyRow } | { error: string };
export interface ApiKeysProps {
  keys: ApiKeyRow[];
  projects: { id: string; name: string }[];
  onCreate: (draft: ApiKeyDraft) => Promise<ApiKeyCreated>;
  onRevoke: (id: string) => Promise<void>;
  title?: string;
  description?: string;
}
type ApiKey = ApiKeyRow;
type Scope = ApiKeyScope;

const scopeOptions = [{ value: "read", label: "Solo lectura" }, { value: "write", label: "Lectura y escritura" }];
const scopeLabel = (scope: Scope) => (scope === "write" ? "Lectura y escritura" : "Solo lectura");
const expiryOptions = [{ value: "0", label: "Nunca" }, { value: "30", label: "30 días" }, { value: "90", label: "90 días" }, { value: "365", label: "1 año" }];
const easeEnter = [...motionTokens.ease.enter] as [number, number, number, number];
const easeStandard = [...motionTokens.ease.standard] as [number, number, number, number];
const instant = { duration: 0 };
const rest: TargetAndTransition = { opacity: 1, y: "0em", filter: "blur(0px)" };
const rise: TargetAndTransition = { opacity: 0, y: "0.35em", filter: `blur(${motionTokens.blur.soft}px)` };
const lift: TargetAndTransition = { opacity: 0, y: "-0.3em", filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast, ease: easeStandard } };
const roll = {
  enter: (direction: number) => ({ opacity: 0, y: `${direction * .6}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
  center: { opacity: 1, y: "0em", filter: "blur(0px)" },
  exit: (direction: number) => ({ opacity: 0, y: `${direction * -.6}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
};

const masked = (key: ApiKey) => `${key.prefix}••••`;

/** Changing words rise out of a soft blur; the leaving copy is hidden from assistive tech while it fades. */
function SwapText({ text, reduced }: { text: string; reduced: boolean }) {
  return <span className={styles.swap}><AnimatePresence mode="popLayout" initial={false}><SwapWord key={text} text={text} reduced={reduced} /></AnimatePresence></span>;
}
function SwapWord({ text, reduced }: { text: string; reduced: boolean }) {
  const present = useIsPresent();
  return <motion.span className={styles.swapText} aria-hidden={present ? undefined : true} initial={reduced ? { opacity: 0 } : rise} animate={rest} exit={reduced ? { opacity: 0, transition: instant } : lift} transition={reduced ? instant : { duration: motionTokens.duration.standard, ease: easeEnter }}>{text}</motion.span>;
}

/** The count rolls up when a key arrives and down when one is revoked. */
function RollingCount({ value, reduced }: { value: number; reduced: boolean }) {
  const [shown, setShown] = useState({ value, direction: 1 });
  if (shown.value !== value) setShown({ value, direction: value > shown.value ? 1 : -1 });
  return <span className={styles.roll} aria-hidden="true"><AnimatePresence mode="popLayout" initial={false} custom={shown.direction}>
    <motion.span key={value} custom={shown.direction} variants={roll} initial={reduced ? false : "enter"} animate="center" exit={reduced ? undefined : "exit"} transition={reduced ? instant : { y: motionTokens.spring.snappy, opacity: { duration: motionTokens.duration.fast }, filter: { duration: motionTokens.duration.fast } }}>{value}</motion.span>
  </AnimatePresence></span>;
}

/** A line drawn across revoked text, from its first letter to its last. */
function Strike({ on, delay, reduced }: { on: boolean; delay: number; reduced: boolean }) {
  return <motion.span className={styles.strike} aria-hidden="true" initial={false} animate={{ scaleX: on ? 1 : 0 }} transition={reduced ? instant : { duration: motionTokens.duration.considered, ease: easeEnter, delay }} />;
}

/**
 * Sizes the create shell with real width and height, so nothing inside is ever stretched. The button's width and the toolbar's width are measured;
 * opening springs from one to the other while the height follows the panel's content. Changes the person caused animate; later reflows follow at once.
 */
function useShellSize(open: boolean, reduced: boolean) {
  const width = useMotionValue<number | "auto">("auto");
  const height = useMotionValue<number | "auto">("auto");
  const [size, setSize] = useState({ track: 0, face: 0, row: 0, inner: 0 });
  const trackRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  const armedUntil = useRef(0);
  const running = useRef<{ width?: AnimationPlaybackControls; height?: AnimationPlaybackControls }>({});

  useLayoutEffect(() => { openRef.current = open; }, [open]);
  useEffect(() => {
    const track = trackRef.current, face = faceRef.current, inner = innerRef.current;
    if (!track || !face || !inner || typeof ResizeObserver === "undefined") return;
    // The button's width is only read while it is closed; the open title may be a different length.
    const observer = new ResizeObserver(() => setSize(current => {
      const next = { track: track.getBoundingClientRect().width, face: openRef.current && current.face ? current.face : face.getBoundingClientRect().width, row: face.offsetHeight, inner: inner.getBoundingClientRect().height };
      return next.track === current.track && next.face === current.face && next.row === current.row && next.inner === current.inner ? current : next;
    }));
    [track, face, inner].forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!size.track || !size.face || !size.row) return;
    const moving = !reduced && performance.now() < armedUntil.current;
    const to = (value: MotionValue<number | "auto">, target: number, key: "width" | "height") => {
      const from = value.get();
      running.current[key]?.stop();
      if (!moving || typeof from !== "number") value.jump(target);
      else if (Math.abs(from - target) > .5) running.current[key] = animate(value, target, motionTokens.spring.smooth);
    };
    to(width, open ? size.track : size.face, "width");
    to(height, open ? Math.max(size.inner, size.row) : size.row, "height");
  }, [open, size, reduced, width, height]);
  useEffect(() => () => { running.current.width?.stop(); running.current.height?.stop(); }, []);

  const arm = () => { armedUntil.current = performance.now() + 900; };
  return { width, height, trackRef, faceRef, innerRef, arm };
}

type RowProps = { item: ApiKey; rowId: string; open: boolean; fresh: boolean; revoked: boolean; reduced: boolean; onToggle: () => void; onRevoke: () => void; triggerRef: (node: HTMLButtonElement | null) => void };

function KeyRow({ item, rowId, open, fresh, revoked, reduced, onToggle, onRevoke, triggerRef }: RowProps) {
  const detailId = `${rowId}-detail`;
  return <motion.div id={rowId} role="listitem" className={styles.row} data-open={open} data-fresh={fresh} data-revoked={revoked}
    initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
    exit={reduced ? { opacity: 0, transition: instant } : { opacity: 0, height: 0, transition: { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: easeStandard } } }}
    transition={reduced ? instant : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: easeEnter, delay: .08 } }}>
    <div className={styles.rowInner}>
      <span className={styles.flash} aria-hidden="true" />
      <button ref={triggerRef} className={styles.trigger} type="button" aria-expanded={open} aria-controls={open ? detailId : undefined} disabled={revoked} onClick={onToggle}>
        <span className={styles.identity}>
          <span className={styles.nameLine}>
            <span className={styles.strikeable}><span className={styles.name}>{item.name}</span><Strike on={revoked} delay={0} reduced={reduced} /></span>
            <Badge size="sm" tone={item.scope === "write" ? "warning" : "neutral"} className={styles.env}>{item.scope === "write" ? "Escritura" : "Lectura"}</Badge>
          </span>
          <span className={styles.strikeable}><span className={styles.masked} aria-hidden="true">{masked(item)}</span><Strike on={revoked} delay={.08} reduced={reduced} /></span>
          <span className={styles.srOnly}>{`Llave que empieza por ${item.prefix}${revoked ? ", revocada" : ""}`}</span>
        </span>
        <span className={styles.scopes}><span className={styles.srOnly}>Alcance: </span><span className={styles.chip}>{item.project ?? "Todos los proyectos"}</span>{item.expires ? <span className={styles.chip}>{item.expires}</span> : null}</span>
        <span className={styles.dates}>
          <span className={styles.used}>{item.idle ? <><TriangleAlert className={styles.idleIcon} size={13} strokeWidth={1.75} aria-hidden="true" /><span className={styles.srOnly}>Idle, </span></> : null}{item.used === "never" ? "Sin usar" : `Usada ${item.used}`}</span>
          <span className={styles.created}>Creada {item.created}</span>
        </span>
        <ChevronDown className={styles.chevron} size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {open && <motion.div key="detail" id={detailId} className={styles.detail} role="region" aria-label={`Detalles de ${item.name}`}
          initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
          exit={reduced ? { opacity: 0, transition: instant } : { height: 0, opacity: 0, transition: { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } } }}
          transition={reduced ? instant : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: easeEnter, delay: .05 } }}>
          <div className={styles.detailInner}>
            <dl className={styles.facts}>
              <div><dt>Creada por</dt><dd><Avatar name={item.owner.name} src={item.owner.photo} size="sm" aria-hidden="true" />{item.owner.name}</dd></div>
              <div><dt>Último uso</dt><dd>{item.used === "never" ? "Aún sin peticiones" : item.used}</dd></div>
              <div><dt>Permisos</dt><dd>{scopeLabel(item.scope)}</dd></div>
              <div className={styles.narrowFact}><dt>Creada</dt><dd>{item.created}</dd></div>
              <div className={`${styles.narrowFact} ${styles.scopeFact}`}><dt>Alcance</dt><dd className={styles.factChips}><span className={styles.chip}>{item.project ?? "Todos los proyectos"}</span>{item.expires ? <span className={styles.chip}>{item.expires}</span> : null}</dd></div>
            </dl>
            <div className={styles.revokeRow}>
              <p className={styles.revokeNote}>{item.idle ? <><TriangleAlert className={styles.idleIcon} size={16} strokeWidth={1.75} aria-hidden="true" /><span>{item.idle}</span></> : <span>Las peticiones con esta llave fallan en cuanto la revocas.</span>}</p>
              <HoldToConfirm label="Mantén para revocar" confirmedLabel="Revocada" onConfirm={onRevoke} />
            </div>
          </div>
        </motion.div>}
      </AnimatePresence>
    </div>
  </motion.div>;
}

export function ApiKeys({ keys: initialKeys, projects, onCreate, onRevoke, title: heading = "Llaves de API", description = "Se envían como «Authorization: Bearer mx_…». Solo guardamos su huella: el secreto se ve una vez." }: ApiKeysProps) {
  const id = useId();
  const reduced = useReducedMotion() ?? false;
  const [keys, setKeys] = useState<ApiKey[]>(initialKeys);
  const [synced, setSynced] = useState(initialKeys);
  if (synced !== initialKeys) { setSynced(initialKeys); setKeys(initialKeys); }
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<"form" | "reveal">("form");
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [projectId, setProjectId] = useState("all");
  const [days, setDays] = useState("0");
  const [errors, setErrors] = useState<{ name?: string; form?: string }>({});
  const [generating, setGenerating] = useState(false);
  const [secret, setSecret] = useState("");
  const [freshId, setFreshId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string[]>([]);
  const [status, setStatus] = useState("Abre una llave para ver quién la creó y cuándo se usó");
  const { width: shellWidth, height: shellHeight, trackRef, faceRef, innerRef, arm } = useShellSize(open, reduced);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const revealRef = useRef<HTMLDivElement>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const keysRef = useRef(keys);
  const timers = useRef<number[]>([]);
  const attempt = useRef(0);
  const createdName = useRef("");
  const title = open && phase === "reveal" ? "Llave creada" : "Crear llave";

  useEffect(() => { keysRef.current = keys; }, [keys]);
  useEffect(() => { const pending = timers.current; return () => pending.forEach(timer => window.clearTimeout(timer)); }, []);
  const later = (run: () => void, ms: number) => { timers.current.push(window.setTimeout(run, ms)); };

  function openPanel() {
    arm();
    setPhase("form"); setName(""); setScope("read"); setProjectId("all"); setDays("0"); setErrors({}); setGenerating(false);
    setOpen(true);
    setStatus("Ponle nombre, elige sus permisos y su alcance");
    requestAnimationFrame(() => nameRef.current?.focus({ preventScroll: true }));
  }

  function closePanel() {
    if (!open) return;
    attempt.current++;
    arm();
    setOpen(false);
    setGenerating(false);
    if (phase === "reveal") { setFreshId(null); setStatus(`${createdName.current} añadida. Solo queda visible su comienzo.`); }
    else setStatus("Llave descartada");
    toggleRef.current?.focus({ preventScroll: true });
  }

  function onShellKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || !open) return;
    event.stopPropagation();
    closePanel();
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generating) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setErrors({ name: "Ponle un nombre para reconocerla" });
      setStatus("Ponle un nombre para reconocerla");
      nameRef.current?.focus();
      return;
    }
    setErrors({});
    const token = ++attempt.current;
    setGenerating(true);
    setStatus(`Generando ${trimmed}.`);
    let result: ApiKeyCreated;
    try { result = await onCreate({ name: trimmed, scope, projectId: projectId === "all" ? null : projectId, days: Number(days) }); }
    catch { result = { error: "No se pudo crear la llave. Inténtalo de nuevo." }; }
    if (token !== attempt.current) return;
    setGenerating(false);
    if ("error" in result) { setErrors({ form: result.error }); setStatus(result.error); return; }
    createdName.current = trimmed;
    arm();
    setSecret(result.secret);
    setKeys(current => [result.key, ...current.filter(k => k.id !== result.key.id)]);
    setFreshId(result.key.id);
    setPhase("reveal");
    setStatus(`${trimmed} creada. Copia el secreto ahora: no se volverá a mostrar.`);
    requestAnimationFrame(() => revealRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true }));
  }

  function toggleRow(item: ApiKey) {
    const next = expanded === item.id ? null : item.id;
    setExpanded(next);
    setStatus(next ? `Detalles de ${item.name} abiertos` : `Detalles de ${item.name} cerrados`);
  }

  function revoke(item: ApiKey) {
    setRevoking(current => [...current, item.id]);
    setStatus(`${item.name} revocada.`);
    void onRevoke(item.id).catch(() => setStatus(`No se pudo revocar ${item.name}.`));
    later(() => {
      const list = keysRef.current, index = list.findIndex(key => key.id === item.id);
      const neighbour = list[index + 1] ?? list[index - 1];
      const heldFocus = document.getElementById(`${id}-${item.id}`)?.contains(document.activeElement) ?? false;
      setKeys(current => current.filter(key => key.id !== item.id));
      setRevoking(current => current.filter(key => key !== item.id));
      setExpanded(current => current === item.id ? null : current);
      if (heldFocus) requestAnimationFrame(() => (neighbour ? triggers.current.get(neighbour.id) : toggleRef.current)?.focus({ preventScroll: true }));
    }, 900);
  }

  return (
    <section className={styles.keys} aria-labelledby={`${id}-heading`}>
      <div className={styles.top}>
        <header className={styles.header}>
          <h2 id={`${id}-heading`}>{heading}</h2>
          <p>{description}</p>
        </header>

        <div ref={trackRef} className={styles.toolbar} onKeyDown={onShellKey}>
          <p className={styles.count} data-hidden={open} inert={open}>
            <RollingCount value={keys.length} reduced={reduced} /><span className={styles.srOnly}>{keys.length}</span> {keys.length === 1 ? "llave activa" : "llaves activas"}
          </p>
          <motion.div className={styles.shell} data-open={open} style={{ width: shellWidth, height: shellHeight }}>
            <div ref={innerRef} className={styles.shellInner}>
              <div ref={faceRef} className={styles.face}>
                <button ref={toggleRef} className={styles.toggle} type="button" aria-label={open ? "Cerrar" : "Crear llave"} aria-expanded={open} aria-controls={open ? `${id}-panel` : undefined} onClick={open ? closePanel : openPanel}>
                  <motion.span className={styles.toggleIcon} initial={false} animate={{ rotate: open ? 45 : 0 }} transition={reduced ? instant : motionTokens.spring.snappy}><Plus size={16} strokeWidth={1.75} aria-hidden="true" /></motion.span>
                </button>
                <span id={`${id}-title`} className={styles.title} role={open ? "heading" : undefined} aria-level={open ? 3 : undefined} aria-hidden={open ? undefined : true}><SwapText text={title} reduced={reduced} /></span>
              </div>

              <AnimatePresence initial={false}>
                {open && <motion.div key="body" id={`${id}-panel`} className={styles.body} role="group" aria-labelledby={`${id}-title`}
                  initial={{ opacity: 0 }} animate={{ opacity: 1, transition: reduced ? instant : { duration: motionTokens.duration.standard + .04, ease: easeEnter, delay: .14 } }} exit={{ opacity: 0, transition: reduced ? instant : { duration: motionTokens.duration.instant, ease: easeStandard } }}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {phase === "form" ? <motion.form key="form" className={styles.form} noValidate onSubmit={generate} exit={{ opacity: 0, transition: reduced ? instant : { duration: motionTokens.duration.instant } }}>
                      <div className={styles.fields}>
                        <Input ref={nameRef} label="Nombre" placeholder="Home Assistant" autoComplete="off" maxLength={120} value={name} error={errors.name}
                          onChange={event => { setName(event.target.value); if (errors.name) setErrors(current => ({ ...current, name: undefined })); }} />
                        <div className={styles.envField}>
                          <span className={styles.fieldLabel} aria-hidden="true">Permisos</span>
                          <SegmentedControl label="Permisos" value={scope} options={scopeOptions} onValueChange={value => setScope(value as Scope)} />
                        </div>
                      </div>
                      <div className={styles.fields}>
                        <Select label="Limitar a proyecto" value={projectId} onValueChange={setProjectId} options={[{ value: "all", label: "Todos los proyectos" }, ...projects.map(p => ({ value: p.id, label: p.name }))]} />
                        <Select label="Caduca" value={days} onValueChange={setDays} options={expiryOptions} />
                      </div>
                      <AnimatePresence initial={false}>
                        {errors.form && <motion.p key="error" className={styles.scopeError} role="alert" initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduced ? { opacity: 0, transition: instant } : { height: 0, opacity: 0 }} transition={reduced ? instant : motionTokens.spring.smooth}><span>{errors.form}</span></motion.p>}
                      </AnimatePresence>
                      <div className={styles.actions}>
                        <span className={styles.hint}><SwapText text={scope === "write" ? "Podrá crear tareas y cambiar datos" : "Solo podrá consultar datos"} reduced={reduced} /></span>
                        <Button type="button" variant="ghost" onClick={closePanel}>Cancelar</Button>
                        <Button type="submit" loading={generating}>Generar llave</Button>
                      </div>
                    </motion.form> : <motion.div key="reveal" ref={revealRef} className={styles.reveal} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? instant : { duration: motionTokens.duration.standard + .08, ease: easeEnter, delay: .06 }}>
                      <div className={styles.secretBlock}>
                        <span id={`${id}-secret-label`} className={styles.fieldLabel}>Llave secreta</span>
                        <div className={styles.secretField} role="group" aria-labelledby={`${id}-secret-label`}>
                          <motion.code className={styles.secret} initial={reduced ? false : { opacity: 0, filter: `blur(${motionTokens.blur.text}px)` }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={{ duration: motionTokens.duration.considered, ease: easeEnter, delay: .14 }}>{secret}</motion.code>
                          <CopyButton value={secret} label="Copiar" onCopied={() => setStatus("Secreto copiado. Guárdalo en el Vault.")} />
                        </div>
                      </div>
                      <p className={styles.once}><TriangleAlert size={16} strokeWidth={1.75} aria-hidden="true" /><span>Cópiala ahora y guárdala en el Vault. Al cerrar este panel no la volverás a ver.</span></p>
                      <div className={styles.actions}>
                        <Button type="button" onClick={closePanel}>Listo</Button>
                      </div>
                    </motion.div>}
                  </AnimatePresence>
                </motion.div>}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>

      <div className={styles.list} role="list" aria-label="Llaves activas">
        <AnimatePresence initial={false}>
          {keys.map(item => <KeyRow key={item.id} item={item} rowId={`${id}-${item.id}`} open={expanded === item.id} fresh={freshId === item.id} revoked={revoking.includes(item.id)} reduced={reduced}
            onToggle={() => toggleRow(item)} onRevoke={() => revoke(item)}
            triggerRef={node => { if (node) triggers.current.set(item.id, node); else triggers.current.delete(item.id); }} />)}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {keys.length === 0 && <motion.div key="empty" className={styles.empty} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: reduced ? instant : { duration: motionTokens.duration.standard, delay: .3 } }} exit={{ opacity: 0, transition: instant }}>
          <p>Sin llaves activas</p>
          <span>Crea una para conectar Home Assistant, Alexa o tus scripts.</span>
        </motion.div>}
      </AnimatePresence>

      <footer className={styles.srOnly}>
        <p role="status" aria-live="polite">{status}</p>
      </footer>
    </section>
  );
}

export default ApiKeys;
