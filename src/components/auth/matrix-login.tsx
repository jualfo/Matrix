"use client";

import { useActionState, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionStyle, type Transition, type Variants } from "motion/react";
import { Mail01Icon as Mail, ArrowLeft01Icon as Back } from "@hugeicons/core-free-icons";
import Link from "next/link";
import { signInWithPassword } from "@/lib/actions/password-auth";
import { Icon as Glyph } from "@/components/arc/lib/icons";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import styles from "@/components/arc/blocks/login-centered/login-centered.module.css";

type Step = "start" | "password";
type Provider = "Google" | "GitHub";
type StepCustom = { direction: number; reduce: boolean };

/** The official four-colour Google "G"; Apple and GitHub ship monochrome marks, drawn in currentColor. */
function GoogleLogo({ className }: { className?: string }) {
  return <svg className={className} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>;
}


/** Monochrome provider marks in currentColor, so they stay neutral in both themes. */
const providerMarks: Record<"GitHub", string> = {
  Google: "M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z",
  GitHub: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
};
/** Concentric rings behind the card. Outer rings drift further, so the set reads as depth rather than a flat pattern. */
const rings = Array.from({ length: 14 }, (_, index) => ({ r: 224 + index * 60, k: 1 + index * .34, major: index % 3 === 2 }));
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

/** Steps rise into place out of a small blur; going back, they settle down from above. */
const stepMotion: Variants = {
  enter: ({ direction, reduce }: StepCustom) => reduce ? { opacity: 0 } : { opacity: 0, y: direction * 12, filter: `blur(${motionTokens.blur.subtle}px)` },
  center: ({ reduce }: StepCustom) => ({ opacity: 1, y: 0, filter: "blur(0px)", transition: reduce ? { duration: motionTokens.duration.instant } : { y: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: motionTokens.ease.enter }, filter: { duration: motionTokens.duration.standard, ease: motionTokens.ease.enter } } }),
  exit: ({ direction, reduce }: StepCustom) => reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: direction * -8, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.exit, ease: motionTokens.ease.standard } },
};
const swap = (reduce: boolean) => ({
  initial: reduce ? { opacity: 0 } : { opacity: 0, y: 6, filter: `blur(${motionTokens.blur.subtle}px)` },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -4, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast } },
  transition: (reduce ? { duration: motionTokens.duration.instant } : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }) as Transition,
});

/** The card follows its content on a spring only while the view changes; otherwise it stays auto, so field messages open without lag. */
function useViewHeight(view: string, reduce: boolean) {
  const track = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | "auto">("auto");
  const measured = useRef(0);
  const gliding = useRef(false);
  const lastView = useRef(view);
  const glide = useCallback((to: number) => {
    gliding.current = true;
    animate(height, to, { ...motionTokens.spring.smooth, onComplete: () => { gliding.current = false; height.jump("auto"); } });
  }, [height]);
  useEffect(() => {
    const node = track.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      measured.current = entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight;
      if (gliding.current) glide(measured.current);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [glide]);
  useLayoutEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    const current = height.get();
    const from = typeof current === "number" ? current : measured.current;
    const to = track.current?.offsetHeight ?? 0;
    if (reduce || !from || !to) { gliding.current = false; height.jump("auto"); return; }
    if (current === "auto") height.jump(from);
    glide(to);
  }, [view, reduce, height, glide]);
  return { track, height };
}

/** Pointer drift for the line backdrop: fine pointers with hover only, never under reduced motion. */
function useDrift(reduce: boolean) {
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  // motion: ambient backdrop drift trails the pointer slowly on purpose; it is not interface feedback.
  const x = useSpring(pointerX, motionTokens.spring.smooth);
  const y = useSpring(pointerY, motionTokens.spring.smooth);
  const dx = useTransform(x, value => `${value.toFixed(2)}px`);
  const dy = useTransform(y, value => `${value.toFixed(2)}px`);
  const canHover = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => { canHover.current = query.matches; };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (reduce || !canHover.current || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    pointerX.set(((event.clientX - box.left) / box.width - .5) * -2);
    pointerY.set(((event.clientY - box.top) / box.height - .5) * -2);
  };
  const onPointerLeave = () => { pointerX.set(0); pointerY.set(0); };
  return { style: { "--dx": dx, "--dy": dy } as MotionStyle, onPointerMove, onPointerLeave };
}


export type MatrixLoginProps = { hasGoogle: boolean; hasGithub: boolean; canRegister: boolean; error?: string | null };

/** Entrada a Matrix con el bloque Login de Arc: correo y contraseña o Google/GitHub; después siempre el 2FA. */
export function MatrixLogin({ hasGoogle, hasGithub, canRegister, error }: MatrixLoginProps) {
  const reduce = !!useReducedMotion();
  const [step, setStep] = useState<Step>("start");
  const [direction, setDirection] = useState(1);
  const [busy, setBusy] = useState<null | Provider>(null);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState(error ?? "Solo cuentas autorizadas");
  const [state, action, pending] = useActionState(signInWithPassword, undefined);
  const emailRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const { track, height } = useViewHeight(step, reduce);
  const drift = useDrift(reduce);
  const custom: StepCustom = { direction, reduce };
  const providers = ([hasGoogle && "Google", hasGithub && "GitHub"].filter(Boolean) as Provider[]);

  useEffect(() => {
    if (step === "password") emailRef.current?.focus();
    else startRef.current?.focus();
  }, [step]);
  useEffect(() => {
    if (state?.error) setStatus(state.error);
  }, [state]);

  function go(next: Step, towards: number) {
    setDirection(towards);
    setStep(next);
    setStatus(next === "password" ? "Entra con tu correo y contraseña" : "Elige cómo entrar");
  }

  function signInWith(provider: Provider) {
    if (busy) return;
    setBusy(provider);
    setStatus(`Abriendo ${provider}…`);
    window.location.href = provider === "Google" ? "/api/auth/google" : "/api/auth/github";
  }

  return (
    <section className={[styles.screen, styles.fullScreen].join(" ")} aria-label="Entrar a Matrix" onPointerMove={drift.onPointerMove} onPointerLeave={drift.onPointerLeave}>
      <motion.div className={styles.backdrop} style={drift.style} aria-hidden="true">
        <svg className={styles.lines}>
          <svg x="50%" y="50%" overflow="visible">
            <line className={styles.axis} x1="-2400" x2="2400" y1="0" y2="0" />
            <line className={styles.axis} x1="0" x2="0" y1="-2400" y2="2400" />
            {rings.map((ring) => <circle key={ring.r} className={ring.major ? `${styles.ring} ${styles.ringMajor}` : styles.ring} r={ring.r} cx="0" cy="0" style={{ "--k": ring.k } as CSSProperties} />)}
          </svg>
        </svg>
      </motion.div>

      <header className={styles.bar}>
        <span className={styles.mark}>
          <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 22, height: 22, borderRadius: 6, background: "color-mix(in oklab, var(--brand, #22c55e) 18%, transparent)", color: "var(--brand, #22c55e)", fontFamily: "var(--font-mono, monospace)", fontWeight: 700, fontSize: 12 }}>M</span>
          Matrix
        </span>
        {canRegister && (
          <p className={styles.switch}>
            <span className={styles.switchPrompt}><span>¿Primera vez?</span></span>
            <Link href="/registro" className="text-sm font-medium hover:underline">Crear cuenta</Link>
          </p>
        )}
      </header>

      <div className={styles.stage}>
        <div className={styles.card}>
          <motion.div className={styles.viewport} style={{ height }}>
            <div ref={track} className={styles.track}>
              <AnimatePresence mode="popLayout" initial={false} custom={custom}>
                {step === "start" && (
                  <motion.div key="start" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                    <div className={styles.heading}>
                      <h2>Entrar a Matrix</h2>
                      <p>Tu centro de control. Después te pediremos el código de verificación.</p>
                    </div>
                    {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
                    <div className={styles.actions}>
                      <Button ref={startRef} type="button" className={styles.wide} aria-disabled={!!busy || undefined} onClick={() => go("password", 1)}>
                        <Glyph icon={Mail} size={16} />
                        Entrar con correo y contraseña
                      </Button>
                    </div>
                    {providers.length > 0 && (
                      <>
                        <div className={styles.divider}>o</div>
                        <div className={styles.sso} role="group" aria-label="Entrar con otra cuenta">
                          {providers.map((provider) => (
                            <Button key={provider} type="button" variant="secondary" className={styles.ssoButton} aria-label={`Continuar con ${provider}`} aria-disabled={(!!busy && busy !== provider) || undefined} loading={busy === provider} onClick={() => signInWith(provider)}>
                              {provider === "Google" ? <GoogleLogo /> : <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={providerMarks.GitHub} /></svg>}
                              {provider}
                            </Button>
                          ))}
                        </div>
                      </>
                    )}
                  </motion.div>
                )}

                {step === "password" && (
                  <motion.div key="password" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                    <div className={styles.heading}>
                      <h2>Correo y contraseña</h2>
                      <p>Solo correos autorizados. Luego, tu código de dos pasos.</p>
                    </div>
                    <form className={styles.form} action={action} noValidate>
                      <Input ref={emailRef} label="Correo" type="email" name="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="tu@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                      <Input label="Contraseña" type="password" name="password" autoComplete="current-password" error={state?.error} />
                      <Button type="submit" className={styles.wide} loading={pending}>Entrar</Button>
                    </form>
                    <Button variant="ghost" size="sm" type="button" className={styles.textButton} onClick={() => go("start", -1)}>
                      <Glyph icon={Back} size={14} />
                      Otras formas de entrar
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>

      <footer className={styles.foot}>
        <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
        <span className={styles.status} aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={status} {...swap(reduce)}>{status}</motion.span>
          </AnimatePresence>
        </span>
        <nav className={styles.legal} aria-label="Legal">
          <Link href="/privacidad">Privacidad</Link>
        </nav>
      </footer>
    </section>
  );
}
