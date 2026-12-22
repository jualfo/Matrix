"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp02Icon as ArrowUp, ArrowDown01Icon as ChevronDown, ArrowRight01Icon as ChevronRight, MessageQuestionIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/arc/lib/icons";
import { Button } from "@/components/arc/button/button";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import { AnthropicMark, GeminiColorMark, OpenaiMark } from "@/components/arc/provider-status/provider-status-marks";
import styles from "@/components/arc/blocks/support-widget/support-widget.module.css";
import { quickAsk } from "@/lib/actions/ai";
import { EmojiButton } from "@/components/ui/emoji-button";
import { Input } from "@/components/ui/input";

type Provider = "claude" | "codex" | "gemini";
type Msg = { id: number; from: "me" | "ai"; text: string; provider?: Provider; error?: boolean };

const NAMES: Record<Provider, string> = { claude: "Claude", codex: "ChatGPT", gemini: "Gemini" };
const MARK: Record<Provider, (p: { width?: number; height?: number }) => React.ReactElement> = {
  claude: (p) => <AnthropicMark {...p} />,
  codex: (p) => <OpenaiMark {...p} />,
  gemini: (p) => <GeminiColorMark {...p} />,
};
const SUGGESTED = ["¿Qué tengo pendiente hoy?", "¿Quién me debe dinero?", "¿Cómo están los servidores?", "Resume mis correos sin leer"];
const LAUNCHER = 56, HEADER = 60, MAX_W = 384, MAX_H = 560;
const { spring, duration, ease } = motionTokens;
const enterEase = [...ease.enter] as [number, number, number, number];

/** Pregunta rápida (Arc support widget): Claude por defecto, con cambio a Gemini o ChatGPT. */
export function QuickAsk() {
  const reduced = !!useReducedMotion();
  const pathname = usePathname();
  const composerId = useId();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<Provider>("claude");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [vw, setVw] = useState({ w: 1200, h: 800 });
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    const m = () => setVw({ w: window.innerWidth, h: window.innerHeight });
    m();
    window.addEventListener("resize", m);
    return () => window.removeEventListener("resize", m);
  }, []);
  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  }, [msgs, thinking, reduced]);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 120);
  }, [open]);
  // En IA 360 ya hay chat completo: el botón sobra.
  if (pathname.startsWith("/ia") || pathname.startsWith("/ventana")) return null;

  const pw = Math.min(MAX_W, vw.w - 24);
  const ph = Math.min(MAX_H, vw.h - 96);

  async function send(text: string) {
    const q = text.trim();
    if (!q || thinking) return;
    const mine: Msg = { id: nextId.current++, from: "me", text: q };
    const history = msgs.filter((m) => !m.error).map((m) => ({ role: m.from === "me" ? ("user" as const) : ("assistant" as const), content: m.text }));
    setMsgs((c) => [...c, mine]);
    setDraft("");
    setThinking(true);
    const r = await quickAsk(q, provider, history);
    setThinking(false);
    setMsgs((c) => [...c, r.ok ? { id: nextId.current++, from: "ai", text: r.text, provider: r.provider as Provider } : { id: nextId.current++, from: "ai", text: r.error, error: true }]);
  }
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send(draft);
  }

  const panel = (
    <motion.div
      key="panel"
      className={styles.panel}
      style={{ width: pw - 2, height: ph - 2 }}
      role="dialog"
      aria-label="Pregunta rápida"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          setOpen(false);
        }
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: reduced ? duration.instant : duration.standard, ease: enterEase } }}
      exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }}
    >
      <header className={styles.header}>
        <span className="grid size-8 place-items-center rounded-full bg-muted">{MARK[provider]({ width: 16, height: 16 })}</span>
        <div className={styles.headTitle}>
          <span className={styles.headStack}>
            <strong>Pregunta rápida</strong>
            <span>Con {NAMES[provider]} y tus datos de Matrix</span>
          </span>
        </div>
        <Button variant="ghost" size="sm" type="button" className={styles.iconButton} onClick={() => setOpen(false)} aria-label="Cerrar">
          <Icon icon={ChevronDown} size={18} />
        </Button>
      </header>
      <div className="border-b border-border px-4 py-2">
        <SegmentedControl label="IA" value={provider} onValueChange={(v) => setProvider(v as Provider)} options={(["claude", "gemini", "codex"] as Provider[]).map((p) => ({ value: p, label: NAMES[p] }))} />
      </div>
      <div className={styles.thread} ref={threadRef} role="log" aria-label="Conversación" style={{ flex: 1, minHeight: 0, overflowY: "auto", height: ph - HEADER - 140 }}>
        {msgs.length === 0 ? (
          <div className="grid gap-2 p-1">
            <p className="text-xs text-muted-foreground">Pregunta lo que sea sobre tus proyectos, cobros, correo, servidores o la casa.</p>
            {SUGGESTED.map((s) => (
              <button key={s} type="button" className={styles.card} onClick={() => void send(s)}>
                <span className={styles.cardText}>
                  <strong>{s}</strong>
                </span>
                <Icon icon={ChevronRight} />
              </button>
            ))}
          </div>
        ) : (
          <>
            <AnimatePresence initial={false}>
              {msgs.map((m) => (
                <motion.div key={m.id} className={m.from === "me" ? styles.mine : styles.theirs} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : { duration: duration.standard, ease: enterEase }}>
                  <p className={styles.bubble} style={{ whiteSpace: "pre-wrap", ...(m.error ? { color: "var(--danger, #ef4444)" } : {}) }}>
                    {m.text}
                  </p>
                  <span className={styles.stamp}>{m.from === "me" ? "Tú" : m.error ? "Error" : NAMES[m.provider ?? provider]}</span>
                </motion.div>
              ))}
            </AnimatePresence>
            {thinking && (
              <div className={styles.typing}>
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span className={styles.srOnly}>{NAMES[provider]} está pensando</span>
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex items-center gap-1 border-t border-border p-2">
        <form className={styles.composer} onSubmit={onSubmit} style={{ flex: 1, opacity: 1 }}>
          <label className={styles.srOnly} htmlFor={composerId}>
            Pregunta
          </label>
          <Input ref={inputRef} id={composerId} type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Pregunta a ${NAMES[provider]}`} autoComplete="off" />
          <EmojiButton onPick={(e) => setDraft((d) => d + e)} />
          <Button size="sm" type="submit" className={styles.send} disabled={!draft.trim() || thinking} aria-label="Enviar">
            <Icon icon={ArrowUp} />
          </Button>
        </form>
      </div>
      <Link href="/ia" className="px-4 pb-2 text-center text-[11px] text-muted-foreground hover:text-foreground">
        Para trabajo largo, abre IA 360 →
      </Link>
    </motion.div>
  );

  return (
    <div className={styles.root} style={{ position: "fixed", right: 16, bottom: "max(16px, env(safe-area-inset-bottom))", width: open ? pw : LAUNCHER, height: open ? ph : LAUNCHER, margin: 0, zIndex: 40 }} data-tour="ayuda">
      <motion.div className={styles.widget} data-open={open || undefined} initial={false} style={{ position: "relative", ...(open ? {} : { background: "var(--brand)", borderColor: "var(--brand)", color: "#04130a" }) }} animate={{ width: open ? pw : LAUNCHER, height: open ? ph : LAUNCHER, borderRadius: open ? 24 : 28 }} transition={reduced ? { duration: 0 } : spring.resize}>
        <AnimatePresence initial={false}>
          {open ? (
            panel
          ) : (
            <Button size="sm" key="launcher" type="button" className={styles.launcher} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Pregunta rápida a la IA">
              <span className={styles.launcherIcon}>
                <Icon icon={MessageQuestionIcon} size={20} />
              </span>
            </Button>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
