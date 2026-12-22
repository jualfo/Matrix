"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronUp, Minus, X } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import styles from "@/components/arc/blocks/onboarding-tour/onboarding-tour.module.css";
import { MODULES } from "@/lib/modules";
import { finishOnboarding } from "@/lib/actions/onboarding";

type Step = { id: string; title: string; body: string; target?: string };
type Mode = "card" | "tip" | "mini" | "closed";
type Box = { x: number; y: number; width: number; height: number };

/** Más detalle que la descripción corta del menú, para explicar cada módulo en el recorrido. */
const MORE: Record<string, string> = {
  inicio: "El resumen del día: tareas, citas, cobros, alertas y lo que suena en casa. Lo puedes ordenar desde Ajustes › Inicio.",
  ia: "Chatea con Claude, ChatGPT o Gemini usando tus planes, con contexto de tus proyectos. Ves cada paso de lo que hace y el uso de cada plan.",
  proyectos: "Cada proyecto tiene su hub: tareas, cronograma, facturas, GitHub, archivos del servidor o FTP, variables de entorno, correos y más.",
  correo: "Tus Gmail y correos de dominio en una sola bandeja, con categorías, etiquetas, respuestas con IA y envíos programados.",
  calendario: "Semana, mes y agenda con Google Calendar, tareas, hitos y cobros. Planifica la semana con IA.",
  infra: "Servidores con terminal, dominios y DNS (GoDaddy), monitoreo, alertas y la biblioteca de variables de entorno.",
  github: "Repos, pull requests, issues, Actions y tu actividad en 3D por día y hora.",
  facturacion: "Facturas e-CF con la DGII, clientes, cobros y PDF con QR, firma y sello.",
  finanzas: "Ingresos y gastos del negocio y de la casa por separado, cuentas y tarjetas (con bóveda cifrada), escáner de recibos y reporte.",
  vault: "Contraseñas y accesos cifrados. Para ver un secreto se pide tu código de verificación.",
  ajustes: "Perfil, apariencia, seguridad, notificaciones y por qué vía te llegan. Desde aquí puedes repetir este recorrido.",
};

function buildSteps(): Step[] {
  return [
    { id: "hola", title: "Bienvenido a Matrix", body: "Tu centro de control: proyectos, correo, calendario, facturación, finanzas, servidores y casa en un solo sitio. Te enseño dónde está cada cosa." },
    { id: "buscar", title: "Buscar o ejecutar", body: "Pulsa ⌘K (Ctrl+K) para ir a cualquier sitio, crear un proyecto o lanzar una acción sin tocar el ratón.", target: "buscar" },
    { id: "menu", title: "El menú", body: "Cada módulo se despliega con sus secciones. Busca arriba, o pulsa [ para dejar solo los iconos.", target: "menu" },
    ...MODULES.filter((m) => m.id !== "ajustes").map((m) => ({ id: m.id, title: m.label, body: MORE[m.id] ?? `${m.description}.`, target: `mod-${m.id}` })),
    { id: "avisos", title: "Avisos", body: "Alertas del servidor, las webs y la casa. También te llegan por Claude y por la vía que elijas en Ajustes › Notificaciones.", target: "avisos" },
    { id: "ayuda", title: "Pregunta rápida", body: "El botón de abajo a la derecha abre una pregunta rápida a Claude; puedes cambiar a Gemini o ChatGPT.", target: "ayuda" },
    { id: "ajustes", title: "Ajustes", body: MORE.ajustes, target: "ajustes" },
  ];
}

const KEY = "matrix-tour-v2";
const PAD = 6;
const fly = motionTokens.spring.morph;
const enterEase = [...motionTokens.ease.enter] as [number, number, number, number];

function Ring({ value, size }: { value: number; size: number }) {
  const reduce = useReducedMotion();
  const r = (size - 4) / 2;
  return (
    <svg className={styles.ring} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} className={styles.ringTrack} />
      <motion.circle cx={size / 2} cy={size / 2} r={r} className={styles.ringValue} initial={false} animate={{ pathLength: Math.max(0.001, value) }} transition={reduce ? { duration: 0 } : { ...motionTokens.spring.smooth, visualDuration: 0.7 }} style={{ rotate: -90, transformOrigin: "50% 50%" }} />
    </svg>
  );
}

/**
 * Recorrido por todo Matrix con el Onboarding tour de Arc: lista de pasos, foco sobre cada parte real
 * de la interfaz y explicación. Sale solo la primera vez y con ?bienvenida=1 (Ajustes › Repetir).
 */
export function MatrixTour({ pending }: { pending: boolean }) {
  const reduce = !!useReducedMotion();
  const uid = useId();
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const asked = search.get("bienvenida") === "1";
  const [steps] = useState(buildSteps);
  const [mode, setMode] = useState<Mode>(pending || asked ? "card" : "closed");
  const [completed, setCompleted] = useState<string[]>(() => {
    if (typeof window === "undefined" || asked) return [];
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  });
  const [current, setCurrent] = useState<string | null>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [size, setSize] = useState({ width: 300, height: 260 });
  const [tip, setTip] = useState<{ shell: Box; spot: Box | null } | null>(null);
  const [status, setStatus] = useState("");
  const content = useRef<HTMLDivElement | null>(null);
  const primary = useRef<HTMLButtonElement>(null);

  // Repetir desde Ajustes: vuelve a empezar y quita el parámetro de la URL.
  const [prevAsked, setPrevAsked] = useState(asked);
  if (asked !== prevAsked) {
    setPrevAsked(asked);
    if (asked) {
      setMode("card");
      setCompleted([]);
    }
  }
  useEffect(() => {
    if (!asked) return;
    try {
      localStorage.removeItem(KEY);
    } catch {}
    const q = new URLSearchParams(search.toString());
    q.delete("bienvenida");
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [asked, search, pathname, router]);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(completed));
    } catch {}
  }, [completed]);

  useLayoutEffect(() => {
    const measure = () => setView({ width: window.innerWidth, height: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const measureContent = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    content.current = node;
    setSize({ width: node.offsetWidth, height: node.offsetHeight });
  }, []);
  useEffect(() => {
    const node = content.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(() => setSize({ width: node.offsetWidth, height: node.offsetHeight }));
    o.observe(node);
    return () => o.disconnect();
  }, [mode, current]);

  const step = steps.find((s) => s.id === current) ?? null;
  const index = step ? steps.indexOf(step) : -1;
  const progress = completed.length / steps.length;
  const allDone = steps.every((s) => completed.includes(s.id));

  // Coloca la explicación junto a la parte real de la pantalla (o centrada si no se ve, p. ej. en el teléfono).
  useLayoutEffect(() => {
    if (mode !== "tip" || !step) return;
    const frame = requestAnimationFrame(() => {
      const el = step.target ? document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`) : null;
      const a = el?.getBoundingClientRect();
      const visible = a && a.width > 0 && a.height > 0;
      if (visible) el!.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
      const b = visible ? el!.getBoundingClientRect() : null;
      const spot = b ? { x: b.left - PAD, y: b.top - PAD, width: b.width + PAD * 2, height: b.height + PAD * 2 } : null;
      let x: number, y: number;
      if (!spot) {
        x = (view.width - size.width) / 2;
        y = (view.height - size.height) / 2;
      } else if (spot.x + spot.width + 14 + size.width < view.width - 8 && spot.width < view.width / 3) {
        // A la derecha (el menú está a la izquierda).
        x = spot.x + spot.width + 14;
        y = Math.max(8, Math.min(view.height - size.height - 8, spot.y + spot.height / 2 - size.height / 2));
      } else {
        const below = spot.y + spot.height + 14 + size.height <= view.height - 8;
        y = below ? spot.y + spot.height + 14 : Math.max(8, spot.y - 14 - size.height);
        x = Math.max(8, Math.min(view.width - size.width - 8, spot.x + spot.width / 2 - size.width / 2));
      }
      setTip({ shell: { x, y, width: size.width, height: size.height }, spot });
    });
    return () => cancelAnimationFrame(frame);
  }, [mode, step, size.width, size.height, view.width, view.height, reduce]);

  const corner = { shell: { x: view.width - size.width - 16, y: view.height - size.height - 16, width: size.width, height: size.height }, spot: null };
  const placement = mode === "tip" && tip ? tip : corner;

  function markDone(id: string) {
    setCompleted((c) => (c.includes(id) ? c : [...c, id]));
  }
  function start(at?: string) {
    const first = at ?? steps.find((s) => !completed.includes(s.id))?.id ?? steps[0].id;
    setTip(null);
    setCurrent(first);
    setMode("tip");
    setStatus(steps.find((s) => s.id === first)?.title ?? "");
    setTimeout(() => primary.current?.focus({ preventScroll: true }), reduce ? 0 : 420);
  }
  function go(dir: 1 | -1) {
    if (!step) return;
    if (dir === 1) markDone(step.id);
    const next = steps[index + dir];
    if (!next) {
      setMode("card");
      setCurrent(null);
      setTip(null);
      setStatus("Recorrido terminado");
      return;
    }
    setCurrent(next.id);
    setStatus(next.title);
  }
  function close() {
    setMode("closed");
    setCurrent(null);
    setTip(null);
    if (pending) void finishOnboarding();
  }
  function onKey(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && mode === "tip") {
      e.preventDefault();
      setMode("mini");
      setCurrent(null);
      setTip(null);
    }
    if (mode === "tip" && e.key === "ArrowRight") go(1);
    if (mode === "tip" && e.key === "ArrowLeft") go(-1);
  }

  if (mode === "closed" || !view.width) return null;
  const titleId = `${uid}-title`;
  const shellTransition = reduce ? { duration: 0 } : fly;

  return (
    <div className={styles.root} style={{ position: "fixed", inset: 0, width: "auto", maxWidth: "none", margin: 0, zIndex: 60, pointerEvents: "none" } as CSSProperties} onKeyDown={onKey}>
      {mode === "tip" && (
        <motion.div
          className={styles.spot}
          aria-hidden="true"
          initial={false}
          style={{ position: "fixed" }}
          animate={placement.spot ? { x: placement.spot.x, y: placement.spot.y, width: placement.spot.width, height: placement.spot.height, opacity: 1 } : { x: view.width / 2, y: view.height / 2, width: 0, height: 0, opacity: 1 }}
          transition={reduce ? { duration: motionTokens.duration.fast } : { ...fly, opacity: { duration: motionTokens.duration.considered, ease: enterEase } }}
        />
      )}
      <motion.div
        className={styles.shell}
        data-mode={mode}
        role={mode === "tip" ? "dialog" : "region"}
        aria-labelledby={titleId}
        initial={false}
        style={{ position: "fixed", pointerEvents: "auto" }}
        animate={{ x: placement.shell.x, y: placement.shell.y, width: placement.shell.width, height: placement.shell.height, borderRadius: mode === "mini" ? 20 : 14 }}
        transition={shellTransition}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={mode === "tip" ? `tip-${current}` : mode}
            ref={measureContent}
            className={styles.content}
            data-mode={mode}
            initial={reduce ? { opacity: 0 } : { opacity: 0, filter: "blur(4px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={reduce ? { opacity: 0, transition: { duration: motionTokens.duration.instant } } : { opacity: 0, filter: "blur(4px)", transition: { duration: motionTokens.duration.fast, ease: enterEase } }}
            transition={{ duration: reduce ? motionTokens.duration.instant : motionTokens.duration.standard, ease: enterEase, delay: reduce ? 0 : 0.06 }}
          >
            {mode === "mini" && (
              <span className="flex items-center">
                <button type="button" className={styles.miniButton} onClick={() => setMode("card")} aria-expanded="false">
                  <Ring value={progress} size={20} />
                  <span id={titleId}>Recorrido</span>
                  <span className={styles.count}>
                    {completed.length}/{steps.length}
                  </span>
                  <ChevronUp size={14} aria-hidden="true" />
                </button>
                <button type="button" className={styles.ghostIcon} onClick={close} aria-label="Cerrar el recorrido">
                  <X size={14} aria-hidden="true" />
                </button>
              </span>
            )}

            {mode === "card" && (
              <>
                <div className={styles.cardHead}>
                  <Ring value={progress} size={30} />
                  <span className={styles.cardTitle}>
                    <strong id={titleId}>{allDone ? "Ya conoces Matrix" : "Conoce Matrix"}</strong>
                    <span>
                      {completed.length} de {steps.length} vistos
                    </span>
                  </span>
                  <button type="button" className={styles.ghostIcon} onClick={() => setMode("mini")} aria-label="Minimizar">
                    <Minus size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className={styles.ghostIcon} onClick={close} aria-label="Cerrar el recorrido">
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
                <ol className={styles.checklist} style={{ maxHeight: "min(50vh, 420px)", overflowY: "auto" }}>
                  {steps.map((item) => {
                    const done = completed.includes(item.id);
                    return (
                      <li key={item.id} className={styles.checkItem} data-done={done ? "" : undefined}>
                        <span className={styles.checkMark} aria-hidden="true">
                          {done && (
                            <motion.svg viewBox="0 0 16 16" width="16" height="16">
                              <motion.path d="M4.5 8.5 7 11l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} />
                            </motion.svg>
                          )}
                        </span>
                        <span className={styles.checkLabel}>
                          {item.title}
                          <span className={styles.srOnly}>{done ? ", visto" : ""}</span>
                        </span>
                        {!done && (
                          <button type="button" className={styles.showMe} onClick={() => start(item.id)} aria-label={`Ver ${item.title}`}>
                            Ver
                            <ArrowRight size={13} aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <div className={styles.cardFoot}>
                  {allDone ? (
                    <Button type="button" size="sm" variant="secondary" onClick={close}>
                      Cerrar
                    </Button>
                  ) : (
                    <Button ref={primary} type="button" size="sm" onClick={() => start()}>
                      {completed.length ? "Seguir el recorrido" : "Empezar el recorrido"}
                    </Button>
                  )}
                </div>
              </>
            )}

            {mode === "tip" && step && (
              <>
                <div className={styles.tipHead}>
                  <span className={styles.stepCount}>
                    Paso {index + 1} de {steps.length}
                  </span>
                  <button type="button" className={styles.ghostIcon} onClick={() => { setMode("mini"); setCurrent(null); setTip(null); }} aria-label="Pausar el recorrido">
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
                <h3 id={titleId} className={styles.tipTitle}>
                  {step.title}
                </h3>
                <p className={styles.tipBody}>{step.body}</p>
                {completed.includes(step.id) && (
                  <p className={styles.tipDone}>
                    <Check size={14} aria-hidden="true" />
                    Visto
                  </p>
                )}
                <div className={styles.tipFoot}>
                  <span className={styles.dots} aria-hidden="true" style={{ maxWidth: 110, overflow: "hidden" }}>
                    {steps.slice(Math.max(0, index - 3), index + 4).map((s) => (
                      <span key={s.id} data-active={s.id === current ? "" : undefined} data-done={completed.includes(s.id) ? "" : undefined} />
                    ))}
                  </span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => go(-1)} disabled={index <= 0}>
                    Atrás
                  </Button>
                  <Button ref={primary} type="button" size="sm" onClick={() => go(1)}>
                    {index < steps.length - 1 ? "Siguiente" : "Terminar"}
                  </Button>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <p className={styles.srOnly} role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
