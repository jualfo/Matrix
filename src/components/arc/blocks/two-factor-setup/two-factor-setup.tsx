"use client";

import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, KeyboardEvent, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Transition } from "motion/react";
import { Check, CircleAlert, Download, KeyRound, Smartphone } from "lucide-react";
import { Button } from "../../button/button";
import { Checkbox } from "../../checkbox/checkbox";
import { CopyButton } from "../../copy-button/copy-button";
import { GoogleAuthenticatorMark, NorthwindMark, OnePasswordMark } from "./two-factor-setup-marks";
import { encodeQr } from "./two-factor-setup-qr";
import { checkTotp, secondsLeft, totp, TOTP_PERIOD } from "./two-factor-setup-totp";
import styles from "./two-factor-setup.module.css";
import { motionTokens } from "../../lib/motion-tokens";

export type TwoFactorStep = "scan" | "verify" | "backup" | "enabled";

export interface TwoFactorSetupProps {
  /** Product name shown in the authenticator app. */
  issuer?: string;
  /** Your logo on the authenticator entry, drawn at 28px. Defaults to the sample Northwind mark while `issuer` is "Northwind". */
  issuerLogo?: ReactNode;
  /** Account label shown in the authenticator app, usually the email. */
  account?: string;
  /** Base32 TOTP secret from your server. The QR code and setup key are built from it. */
  secret?: string;
  /** One-time recovery codes from your server. */
  backupCodes?: string[];
  /** Checks a six digit code. Resolve true to continue. Without it, the card checks real TOTP codes for `secret` locally and offers a simulated authenticator. */
  verifyCode?: (code: string, signal: AbortSignal) => Promise<boolean>;
  /** Called when the person confirms they saved the codes. Turn two-factor on here; reject to show an error. */
  onEnable?: (signal: AbortSignal) => Promise<void> | void;
  /** Shows a Cancel button on the first step. */
  onCancel?: () => void;
  /** Called from the Done button on the final state. Without it, Done restarts the demo. */
  onDone?: () => void;
  onStepChange?: (step: TwoFactorStep) => void;
  /** Label for the date the app was added, shown on the final state. */
  addedLabel?: string;
  className?: string;
}

const LENGTH = 6;
const STEPS: TwoFactorStep[] = ["scan", "verify", "backup", "enabled"];
const DEFAULT_CODES = ["h4k7-2pmx", "9wqe-7r3d", "t2vn-8kfa", "m6xc-4jhb", "3rpz-q9we", "ky8d-5tmn", "a7fs-2xvq", "e5nh-6wc8"];
const ease = [0.22, 1, 0.36, 1] as const;
const show: Transition = { duration: motionTokens.duration.fast, ease };
const hide: Transition = { duration: motionTokens.duration.instant, ease };
const instant: Transition = { duration: 0 };
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); }, { once: true });
});
const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";
const groupKey = (secret: string) => secret.replace(/\s/g, "").toUpperCase().match(/.{1,4}/g)?.join(" ") ?? secret;

/** One clean crossfade for short labels: old out fast, new in with a 2px rise. */
function Swap({ id, children, reduced, className }: { id: string; children: ReactNode; reduced: boolean; className?: string }) {
  return <span className={[styles.swap, className].filter(Boolean).join(" ")}>
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={id} className={styles.swapItem} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}>{children}</motion.span>
    </AnimatePresence>
  </span>;
}

/** The QR code: data modules merged into one path per row run, finder patterns drawn as rounded eyes. */
function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path, eyes } = useMemo(() => {
    const matrix = encodeQr(value, "M");
    let d = "";
    for (let y = 0; y < matrix.size; y++) {
      for (let x = 0; x < matrix.size; x++) {
        const i = y * matrix.size + x;
        if (!matrix.dark[i] || matrix.finder[i]) continue;
        let run = 1;
        while (x + run < matrix.size && matrix.dark[i + run] && !matrix.finder[i + run]) run++;
        d += `M${x} ${y}h${run}v1h${-run}z`;
        x += run - 1;
      }
    }
    return { size: matrix.size, path: d, eyes: [[0, 0], [matrix.size - 7, 0], [0, matrix.size - 7]] };
  }, [value]);
  return <svg className={styles.qrSvg} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
    <path d={path} fill="currentColor" />
    {eyes.map(([x, y]) => <g key={`${x}-${y}`} shapeRendering="geometricPrecision">
      <rect x={x + .5} y={y + .5} width={6} height={6} rx={1.7} fill="none" stroke="currentColor" strokeWidth={1} />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={.9} fill="currentColor" />
    </g>)}
  </svg>;
}

/** The 30 second window as a ring that empties, kept in sync with the clock by a negative animation delay. */
function CountdownRing({ seconds, delay, reduced }: { seconds: number | null; delay: string | undefined; reduced: boolean }) {
  const low = seconds !== null && seconds <= 5;
  return <svg className={styles.ring} data-low={low || undefined} width={16} height={16} viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="6.25" className={styles.ringTrack} />
    <circle cx="8" cy="8" r="6.25" pathLength={1} className={styles.ringFill} style={reduced || !delay ? { strokeDashoffset: seconds === null ? 0 : 1 - seconds / TOTP_PERIOD } : { animationDelay: delay }} data-running={!reduced && delay ? "" : undefined} />
  </svg>;
}

/** Two-factor setup: scan a real TOTP QR code, confirm a six digit code, save backup codes, done. */
export function TwoFactorSetup({
  issuer = "Northwind",
  issuerLogo = issuer === "Northwind" ? <NorthwindMark /> : null,
  account = "maya@northwind.io",
  secret = "QK7MR2XD5LVNA3WE",
  backupCodes = DEFAULT_CODES,
  verifyCode,
  onEnable,
  onCancel,
  onDone,
  onStepChange,
  addedLabel = "Añadida hoy",
  className,
}: TwoFactorSetupProps) {
  const reduced = useReducedMotion() ?? false;
  const uid = useId();
  const demo = !verifyCode;
  const rootRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<Array<HTMLInputElement | null>>([]);
  const abortRef = useRef<AbortController | null>(null);
  const navigated = useRef(false);

  const [step, setStep] = useState<TwoFactorStep>("scan");
  const [digits, setDigits] = useState<string[]>(() => Array(LENGTH).fill(""));
  const [focused, setFocused] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);
  const [saved, setSaved] = useState(false);
  const [enabling, setEnabling] = useState(false);
  const [enableError, setEnableError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [status, setStatus] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);
  const [liveCode, setLiveCode] = useState<string | null>(null);
  const [ringDelay, setRingDelay] = useState<string | undefined>(undefined);
  const [inView, setInView] = useState(true);

  const cleanSecret = secret.replace(/\s/g, "").toUpperCase();
  const otpauth = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${cleanSecret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  const stepIndex = STEPS.indexOf(step);
  const code = digits.join("");
  const complete = code.length === LENGTH;

  const go = useCallback((next: TwoFactorStep) => {
    navigated.current = true;
    setStep(next);
    onStepChange?.(next);
  }, [onStepChange]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // The countdown only ticks while the verify step is on screen.
  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? true));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (step !== "verify" || !inView) return;
    let cancelled = false, lastWindow = -1, synced = false;
    const tick = () => {
      const now = Date.now();
      if (!synced) { synced = true; setRingDelay(`-${((now / 1000) % TOTP_PERIOD).toFixed(3)}s`); }
      setSeconds(secondsLeft(now));
      const windowIndex = Math.floor(now / 1000 / TOTP_PERIOD);
      if (demo && windowIndex !== lastWindow) {
        lastWindow = windowIndex;
        void totp(cleanSecret, 0, now).then(value => { if (!cancelled) setLiveCode(value ?? "284019"); });
      }
    };
    tick();
    let interval: ReturnType<typeof setInterval> | undefined;
    const align = setTimeout(() => { tick(); interval = setInterval(tick, 1000); }, 1000 - Date.now() % 1000 + 10);
    return () => { cancelled = true; clearTimeout(align); if (interval) clearInterval(interval); };
  }, [step, inView, demo, cleanSecret]);

  // Moving to the verify step puts the caret in the first empty slot.
  useEffect(() => {
    if (step !== "verify" || !navigated.current) return;
    const timer = setTimeout(() => slotRefs.current[Math.max(0, digits.findIndex(d => !d))]?.focus({ preventScroll: true }), reduced ? 0 : 60);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const focusSlot = (index: number) => slotRefs.current[Math.max(0, Math.min(LENGTH - 1, index))]?.focus({ preventScroll: true });

  const submit = useCallback(async (value: string) => {
    if (verifying || value.length !== LENGTH) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setVerifying(true);
    setError(null);
    setStatus("Comprobando el código");
    try {
      const ok = verifyCode ? await verifyCode(value, controller.signal) : (await Promise.all([checkTotp(cleanSecret, value), wait(520, controller.signal)]))[0];
      if (controller.signal.aborted) return;
      if (!ok) {
        setError("Ese código no coincide. Prueba con el más reciente.");
        setStatus("Ese código no coincide");
        focusSlot(LENGTH - 1);
        return;
      }
      setVerified(true);
      setStatus(demo ? "Código verificado. Simulado, no se envió nada." : "Código verificado");
      await wait(reduced ? 0 : 260, controller.signal);
      go("backup");
    } catch (reason) {
      if (isAbort(reason)) return;
      setError("No pudimos comprobar el código. Inténtalo de nuevo.");
      setStatus("No pudimos comprobar el código");
    } finally {
      if (abortRef.current === controller) setVerifying(false);
    }
  }, [verifying, verifyCode, cleanSecret, demo, reduced, go]);

  const writeFrom = (start: number, chars: string) => {
    if (verifying || verified) return;
    const next = [...digits];
    let i = start;
    for (const char of chars) { if (i >= LENGTH) break; next[i++] = char; }
    setDigits(next);
    setError(null);
    const joined = next.join("");
    if (joined.length === LENGTH) { slotRefs.current[LENGTH - 1]?.focus({ preventScroll: true }); void submit(joined); }
    else {
      const from = Math.min(i, LENGTH - 1);
      const empty = next.findIndex((d, index) => index >= from && !d);
      focusSlot(empty === -1 ? from : empty);
    }
  };

  const clearAt = (index: number) => {
    const next = [...digits];
    next[index] = "";
    setDigits(next);
    setError(null);
  };

  const handleChange = (index: number, event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value.replace(/\D/g, "");
    if (!raw) { clearAt(index); return; }
    const previous = digits[index];
    const chars = raw.length === 2 && previous ? (raw[0] === previous ? raw[1] : raw[0]) : raw;
    writeFrom(raw.length >= LENGTH ? 0 : index, chars);
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      if (verifying || verified) return;
      if (digits[index]) clearAt(index);
      else if (index > 0) { clearAt(index - 1); focusSlot(index - 1); }
    } else if (event.key === "Delete") { event.preventDefault(); if (!verifying && !verified) clearAt(index); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); focusSlot(index - 1); }
    else if (event.key === "ArrowRight") { event.preventDefault(); focusSlot(index + 1); }
    else if (event.key === "Home") { event.preventDefault(); focusSlot(0); }
    else if (event.key === "End") { event.preventDefault(); focusSlot(LENGTH - 1); }
    else if (event.key === "Enter") { event.preventDefault(); if (complete) void submit(code); }
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    writeFrom(pasted.length >= LENGTH ? 0 : index, pasted.slice(0, LENGTH));
    setStatus(pasted.length >= LENGTH ? "Código pegado" : "");
  };

  const fillLiveCode = () => {
    if (!liveCode || verifying || verified) return;
    setStatus("Rellenado desde el autenticador simulado");
    writeFrom(0, liveCode);
  };

  const enable = async () => {
    if (!saved || enabling) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setEnabling(true);
    setEnableError(null);
    try {
      if (onEnable) await onEnable(controller.signal); else await wait(560, controller.signal);
      if (controller.signal.aborted) return;
      setStatus(onEnable ? "Verificación en dos pasos activada" : "Verificación en dos pasos activada. Simulado, no se guardó nada.");
      go("enabled");
    } catch (reason) {
      if (isAbort(reason)) return;
      setEnableError("No se pudo activar la verificación en dos pasos. Inténtalo de nuevo.");
      setStatus("No se pudo activar");
    } finally {
      if (abortRef.current === controller) setEnabling(false);
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    setDigits(Array(LENGTH).fill(""));
    setError(null);
    setVerified(false);
    setVerifying(false);
    setSaved(false);
    setEnabling(false);
    setEnableError(null);
    setDownloaded(false);
    navigated.current = false;
    setStep("scan");
    onStepChange?.("scan");
    setStatus("Demo reiniciada");
  };

  const codesText = `${issuer} · códigos de respaldo\n${account}\n\n${backupCodes.join("\n")}\n\nCada código sirve una sola vez. Guárdalos en un lugar seguro.\n`;
  useEffect(() => {
    if (!downloaded) return;
    const timer = setTimeout(() => setDownloaded(false), 1800);
    return () => clearTimeout(timer);
  }, [downloaded]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([codesText], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${issuer.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-codigos-respaldo.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
    setStatus("Códigos de respaldo descargados");
  };

  function handlePrimary() {
    if (step === "scan") { setError(null); go("verify"); }
    else if (step === "verify") void submit(code);
    else if (step === "backup") void enable();
    else if (onDone) onDone();
    else reset();
  }
  function handleSecondary() {
    if (step === "scan") { onCancel?.(); return; }
    abortRef.current?.abort();
    setVerifying(false);
    setDigits(Array(LENGTH).fill(""));
    setError(null);
    go("scan");
  }
  const primary = step === "scan" ? { label: "Continuar", disabled: false, loading: false }
    : step === "verify" ? { label: "Verificar", disabled: !complete || verified, loading: verifying || verified }
    : step === "backup" ? { label: "Activar", disabled: !saved, loading: enabling }
    : { label: "Listo", disabled: false, loading: false };
  const secondary = step === "verify" ? { key: "back", label: "Atrás" } : step === "scan" && onCancel ? { key: "cancel", label: "Cancelar" } : null;

  const panelMotion = (index: number) => {
    const active = index === stepIndex;
    return {
      initial: false as const,
      animate: active ? { opacity: 1, x: 0, visibility: "visible" as const } : { opacity: 0, x: reduced ? 0 : index > stepIndex ? 12 : -12, transitionEnd: { visibility: "hidden" as const } },
      transition: reduced ? { duration: motionTokens.duration.instant } : active ? { opacity: { duration: motionTokens.duration.standard, ease, delay: .06 }, x: { ...motionTokens.spring.smooth, delay: .06 } } : { duration: motionTokens.duration.instant, ease },
      inert: !active,
      "aria-hidden": !active || undefined,
    };
  };

  const titleId = `${uid}-title`;
  const verifyTitleId = `${uid}-verify`;
  const messageId = `${uid}-message`;
  const filled = Math.min(stepIndex + 1, 3);
  const stepLabel = step === "enabled" ? "on" : `${stepIndex + 1}`;

  return <section ref={rootRef} className={[styles.root, className].filter(Boolean).join(" ")} aria-labelledby={titleId} data-step={step}>
    <header className={styles.header}>
      <div className={styles.headerRow}>
        <h2 id={titleId} className={styles.title}>Verificación en dos pasos</h2>
        <Swap id={stepLabel} reduced={reduced} className={styles.stepLabel}>
          {step === "enabled"
            ? <span className={styles.onLabel}><Check size={16} strokeWidth={2} aria-hidden="true" />Activa</span>
            : <span>Paso <span className={styles.num}>{stepIndex + 1}</span> de <span className={styles.num}>3</span></span>}
        </Swap>
      </div>
      <div className={styles.progress} aria-hidden="true">
        {[0, 1, 2].map(i => <span key={i} className={styles.segment}><span className={styles.segmentFill} data-on={i < filled || undefined} data-done={step === "enabled" || undefined} /></span>)}
      </div>
    </header>

    <div className={styles.stage}>
      {/* Step 1: scan */}
      <motion.div className={styles.panel} {...panelMotion(0)}>
        <div className={styles.scan}>
          <div className={styles.qr}><QrCode value={otpauth} label={`Código QR que añade ${issuer} para ${account} a una app de autenticación`} /></div>
          <div className={styles.scanText}>
            <h3 className={styles.stepTitle}>Escanea el código QR</h3>
            <p className={styles.muted}>Abre tu app de autenticación y escanea este código para añadir {issuer}.</p>
          </div>
          <div className={styles.works}>
            <span className={styles.worksItem}><GoogleAuthenticatorMark size={16} />Google Authenticator</span>
            <span className={styles.worksItem}><OnePasswordMark size={16} />1Password</span>
          </div>
          <div className={styles.keyBlock}>
            <span className={styles.meta} id={`${uid}-key`}>¿No puedes escanearlo? Escribe esta clave</span>
            <div className={styles.keyField}>
              <code className={styles.key} aria-labelledby={`${uid}-key`}>{groupKey(cleanSecret)}</code>
              <CopyButton value={cleanSecret} label="Copiar clave" iconOnly variant="plain" />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Step 2: verify */}
      <motion.div className={styles.panel} {...panelMotion(1)}>
        <div className={styles.stack}>
          <div>
            <h3 id={verifyTitleId} className={styles.stepTitle}>Escribe el código de 6 dígitos</h3>
            <p className={styles.muted}>Type the code your app shows for {issuer}. It changes every 30 seconds.</p>
          </div>
          {(() => {
            const entry = <>
              <span className={styles.entryWho}>
                {issuerLogo ? <span className={styles.entryLogo} aria-hidden="true">{issuerLogo}</span> : null}
                <span className={styles.entryText}><span className={styles.entryName}>{issuer}</span><span className={styles.meta}>{account}</span></span>
              </span>
              {demo ? <span className={styles.entryCode}>{liveCode ? `${liveCode.slice(0, 3)} ${liveCode.slice(3)}` : "--- ---"}</span> : null}
              <span className={styles.entryTimer}><CountdownRing seconds={seconds} delay={ringDelay} reduced={reduced} /><span className={styles.seconds}>{seconds ?? TOTP_PERIOD}s</span></span>
            </>;
            return demo
              ? <button type="button" className={[styles.entry, styles.entryButton].join(" ")} onClick={fillLiveCode} disabled={!liveCode || verifying || verified} aria-label={`Autenticador simulado: rellena el código actual de ${issuer}`}>{entry}</button>
              : <div className={styles.entry}>{entry}</div>;
          })()}
          <div className={styles.otp} role="group" aria-labelledby={verifyTitleId} aria-describedby={messageId} data-error={error ? "" : undefined} data-verified={verified || undefined}>
            {digits.map((digit, index) => <Fragment key={index}>
              {index === LENGTH / 2 ? <span className={styles.dash} aria-hidden="true" /> : null}
              <div className={styles.slot} data-active={focused === index || undefined} data-filled={digit ? "" : undefined}>
                <input
                  ref={node => { slotRefs.current[index] = node; }}
                  className={styles.slotInput}
                  value={digit}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  aria-label={`Dígito ${index + 1} de ${LENGTH}`}
                  aria-invalid={error ? true : undefined}
                  readOnly={verifying || verified}
                  onChange={event => handleChange(index, event)}
                  onKeyDown={event => handleKeyDown(index, event)}
                  onPaste={event => handlePaste(index, event)}
                  onFocus={event => { setFocused(index); event.currentTarget.select(); }}
                  onBlur={() => setFocused(current => (current === index ? -1 : current))}
                />
                <span className={styles.glyph} aria-hidden="true">
                  <AnimatePresence initial={false}>
                    {digit ? <motion.span key={digit} className={styles.glyphInner} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}>{digit}</motion.span> : null}
                  </AnimatePresence>
                  {!digit && focused === index && !verifying ? <span className={styles.caret} /> : null}
                </span>
              </div>
            </Fragment>)}
          </div>
          <div className={styles.message} id={messageId}>
            <Swap id={error ? `e:${error}` : verified ? "ok" : "hint"} reduced={reduced} className={styles.messageSwap}>
              {error
                ? <span className={styles.errorText} role="alert"><CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" /><span className={styles.truncate}>{error}</span></span>
                : verified
                  ? <span className={styles.okText}><Check size={16} strokeWidth={2} aria-hidden="true" /><span className={styles.truncate}>Código verificado</span></span>
                  : <span className={styles.hintText}><span className={styles.truncate}>{demo ? "App simulada. Pulsa el código de arriba para rellenarlo." : "Pega o escribe el código."}</span></span>}
            </Swap>
          </div>
        </div>
      </motion.div>

      {/* Step 3: backup codes */}
      <motion.div className={styles.panel} {...panelMotion(2)}>
        <div className={styles.stack}>
          <div>
            <h3 className={styles.stepTitle}>Guarda tus códigos de respaldo</h3>
            <p className={styles.muted}>Cada código sirve una vez. Úsalo para entrar si pierdes el teléfono.</p>
          </div>
          <ol className={styles.codes} aria-label="Códigos de respaldo">
            {backupCodes.map(value => <li key={value} className={styles.code}>{value}</li>)}
          </ol>
          <div className={styles.backupFoot}>
            <div className={styles.check}>
              <Checkbox label="Ya guardé mis códigos de respaldo" checked={saved} onCheckedChange={next => { setSaved(next === true); setEnableError(null); }} />
            </div>
            <div className={styles.actions}>
              <Button variant="secondary" size="sm" onClick={download}>
                {downloaded ? <><Check size={16} strokeWidth={2} aria-hidden="true" />Guardados</> : <><Download size={16} strokeWidth={1.75} aria-hidden="true" />Descargar</>}
              </Button>
              <CopyButton value={codesText} label="Copiar" />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Done */}
      <motion.div className={styles.panel} {...panelMotion(3)}>
        <div className={styles.stack}>
          <div className={styles.doneHead}>
            <svg className={styles.doneMark} width={40} height={40} viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <circle cx="20" cy="20" r="18.5" stroke="currentColor" strokeWidth="1.5" opacity=".28" />
              <motion.path d="M13 20.5l4.8 4.8L27.5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: step === "enabled" ? 1 : 0 }} transition={reduced ? instant : { duration: motionTokens.duration.standard, ease, delay: step === "enabled" ? .14 : 0 }} />
            </svg>
            <div>
              <h3 className={styles.stepTitle}>Verificación en dos pasos activada</h3>
              <p className={styles.muted}>{issuer} te pedirá un código al entrar y antes de ver secretos del Vault.</p>
            </div>
          </div>
          <ul className={styles.summary}>
            <li className={styles.summaryRow}><Smartphone size={16} strokeWidth={1.75} aria-hidden="true" /><span className={styles.summaryName}>App de autenticación</span><span className={styles.meta}>{addedLabel}</span></li>
            <li className={styles.summaryRow}><KeyRound size={16} strokeWidth={1.75} aria-hidden="true" /><span className={styles.summaryName}>Códigos de respaldo</span><span className={styles.meta}><span className={styles.num}>{backupCodes.length}</span> de <span className={styles.num}>{backupCodes.length}</span> sin usar</span></li>
          </ul>
        </div>
      </motion.div>
    </div>

    <footer className={styles.footer}>
      <div className={styles.footLeft}>
        <AnimatePresence initial={false} mode="popLayout">
          {secondary ? <motion.span key={secondary.key} className={styles.footItem} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}>
            <Button variant="ghost" size="sm" onClick={handleSecondary}>{secondary.label}</Button>
          </motion.span> : enableError && step === "backup"
            ? <motion.span key="enable-error" className={[styles.footItem, styles.errorText].join(" ")} role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}><CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" /><span className={styles.truncate}>{enableError}</span></motion.span>
            : null}
        </AnimatePresence>
      </div>
      <Button size="sm" onClick={handlePrimary} disabled={primary.disabled && !primary.loading} loading={primary.loading}>{primary.label}</Button>
    </footer>
    <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
  </section>;
}

export default TwoFactorSetup;
