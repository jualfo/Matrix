"use client";

import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent, type ClipboardEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, FileText, Mic, X } from "lucide-react";
import { motionTokens } from "../../lib/motion-tokens";
import { Tooltip } from "../../tooltip/tooltip";
import { TextShimmer } from "../../text-shimmer/text-shimmer";
import type { ComposerModel, ContextItem, Effort, SlashCommand } from "./composer-data";
import { AttachMenu, AttachmentChip, ContextGlyph, Elapsed, LimitCounter, ModelMenu, SendButton, ToolChip, Waveform, cx, fileKind, formatBytes, type ComposerAttachment, type SendState } from "./composer-parts";
import styles from "./ai-composer.module.css";

const { spring, duration, ease } = motionTokens;

/** Moves, resizes and swaps settle without overshoot, so nothing wobbles. */
const settle = { ...motionTokens.spring.snappy } as const;
/** Single line height plus padding, and the most the field grows before it scrolls. */
const MIN_FIELD = 40;
const MAX_FIELD = 208;
/** Archivos de texto que se insertan en el mensaje. */
const MAX_UPLOAD = 160 * 1024;
const TEXT_FILE = /\.(txt|md|markdown|csv|tsv|json|log|ya?ml|xml|html?|css|js|jsx|ts|tsx|py|sql|sh|php|ini|env)$/i;
/** Pastes with at least this many lines, or this many characters, become an attachment. */
const PASTE_LINES = 12;
const PASTE_CHARS = 1200;
const SPEECH_MS = 4200;

export interface ComposerDraft { text: string; tokens: string[]; attachments: ComposerAttachment[] }
export interface ComposerHandle {
  focus: () => void;
  /** Replace the text, keeping any known command or mention as a token. */
  fill: (text: string) => void;
  addFiles: (files: File[]) => void;
}

export interface ComposerProps {
  models: ComposerModel[];
  model: ComposerModel;
  effort: Effort;
  onModel: (id: string) => void;
  onEffort: (effort: Effort) => void;
  /** «/»: comandos y prompts guardados. Al elegir uno su texto sustituye al comando. */
  commands: SlashCommand[];
  /** «@»: lo que se puede mencionar (en Matrix, proyectos). */
  contexts: ContextItem[];
  /** Un interruptor en la barra, como «Contexto de Matrix». */
  toggle?: { label: string; tip: string; on: boolean; onToggle: () => void };
  /** Botones extra en la barra inferior, junto al conmutador (p. ej. emojis). */
  extra?: ReactNode;
  busy: boolean;
  progress: number | null;
  progressSeconds: number;
  /** Changes with every reply, so the send ring starts empty each time. */
  run: number;
  placeholder: string;
  maxLength: number;
  reduced: boolean;
  /** Bloquea el envío (por ejemplo, el proveedor no está conectado). */
  disabled?: boolean;
  onSubmit: (draft: ComposerDraft) => void;
  onStop: () => void;
  announce: (message: string) => void;
}

type Range = { start: number; end: number; text: string };
type Trigger = { type: "/" | "@"; start: number; query: string };
type Option = { id: string; group?: string; command?: SlashCommand; context?: ContextItem };


/** Where each token sits in the text. A token only counts on word boundaries, so editing one turns it back into plain text. */
export function tokenRanges(text: string, tokens: string[]): Range[] {
  const ranges: Range[] = [];
  for (const token of [...new Set(tokens)].sort((a, b) => b.length - a.length)) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(token, from);
      if (at < 0) break;
      const end = at + token.length;
      const open = at === 0 || /\s/.test(text[at - 1] ?? "");
      const close = end === text.length || /[\s.,;:!?)]/.test(text[end] ?? "");
      if (open && close && !ranges.some(r => at < r.end && end > r.start)) ranges.push({ start: at, end, text: token });
      from = end;
    }
  }
  return ranges.sort((a, b) => a.start - b.start);
}

/** "/" at the start of a line, or "@" after a space, followed by the word being typed. */
function findTrigger(text: string, caret: number, ranges: Range[]): Trigger | null {
  if (ranges.some(r => caret > r.start && caret <= r.end)) return null;
  let i = caret - 1;
  while (i >= 0 && !/\s/.test(text[i] ?? "") && text[i] !== "@" && text[i] !== "/") i -= 1;
  const char = text[i];
  if (i < 0 || (char !== "@" && char !== "/")) return null;
  const before = i === 0 ? "" : text[i - 1] ?? "";
  if (before && !/\s/.test(before)) return null;
  if (char === "/" && before && before !== "\n") return null;
  const query = text.slice(i + 1, caret);
  if (query.length > 24) return null;
  return { type: char, start: i, query };
}

function optionsFor(trigger: Trigger | null, commands: SlashCommand[], contexts: ContextItem[]): Option[] {
  if (!trigger) return [];
  const q = trigger.query.toLowerCase();
  if (trigger.type === "/") return commands.filter(c => c.id.startsWith(q) || c.label.toLowerCase().includes(q)).slice(0, 12).map(c => ({ id: c.id, command: c }));
  return contexts.filter(c => c.label.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q)).slice(0, 12).map(c => ({ id: c.id, group: c.group, context: c }));
}

type Recognition = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const noopSubscribe = () => () => {};
function speechApi(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** The text drawn under the transparent textarea: tokens as marks, plus an empty anchor where the popover attaches. */
function Mirror({ text, placeholder, ranges, anchor, anchorRef }: { text: string; placeholder: string; ranges: Range[]; anchor: number | null; anchorRef: RefObject<HTMLSpanElement | null> }) {
  // Empty, the mirror carries the placeholder invisibly, so a placeholder that wraps on a phone still gets its lines.
  if (!text) return <span className={styles.mirrorPlaceholder}>{placeholder}</span>;
  const nodes: ReactNode[] = [];
  let pos = 0;
  const plain = (to: number) => {
    if (to <= pos) return;
    if (anchor !== null && anchor >= pos && anchor < to) {
      nodes.push(text.slice(pos, anchor), <span key="anchor" ref={anchorRef} />, text.slice(anchor, to));
    } else nodes.push(text.slice(pos, to));
    pos = to;
  };
  for (const range of ranges) {
    plain(range.start);
    nodes.push(<mark key={range.start} className={styles.token} data-kind={range.text.startsWith("/") ? "command" : "mention"}>{range.text}</mark>);
    pos = range.end;
  }
  plain(text.length);
  return <>{nodes}{"\u200b"}</>;
}

/* A small hand-drawn interface, standing in for a captured screenshot. */

let uid = 0;
const nextId = () => `att-${Date.now().toString(36)}-${(uid += 1)}`;

export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(props, ref) {
  const { models, model, effort, onModel, onEffort, commands, contexts, toggle, extra, busy, progress, progressSeconds, run, placeholder, maxLength, reduced, disabled, onSubmit, onStop, announce } = props;
  const knownTokens = useMemo(() => contexts.map(c => `@${c.label}`), [contexts]);
  const [text, setText] = useState("");
  const [tokens, setTokens] = useState<string[]>([]);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [highlight, setHighlight] = useState({ key: "", index: 0 });
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [dictation, setDictation] = useState<{ startedAt: number; phase: "listening" | "transcribing" } | null>(null);
  const [fieldHeight, setFieldHeight] = useState(MIN_FIELD);
  const [popPos, setPopPos] = useState<{ left: number; bottom: number } | null>(null);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastCaret = useRef(0);
  const caretBeforeDictation = useRef<number | null>(null);
  const urls = useRef(new Set<string>());
  const recognition = useRef<Recognition | null>(null);
  const heard = useRef("");
  const keepHeard = useRef(false);
  // El servidor no sabe si el navegador dicta: se decide al hidratar, sin desajustes.
  const canDictate = useSyncExternalStore(noopSubscribe, () => Boolean(speechApi()), () => false);

  const popId = useId();
  const hintId = useId();
  const ranges = useMemo(() => tokenRanges(text, tokens), [text, tokens]);
  const rawTrigger = useMemo(() => (focused && !dictation ? findTrigger(text, caret, ranges) : null), [focused, dictation, text, caret, ranges]);
  const trigger = rawTrigger && rawTrigger.start !== dismissed ? rawTrigger : null;
  const options = useMemo(() => optionsFor(trigger, commands, contexts), [trigger, commands, contexts]);
  const popOpen = Boolean(trigger && (options.length || trigger.type === "@"));
  // The highlight belongs to one query; a new query starts again at the first option.
  const queryKey = trigger ? `${trigger.type}${trigger.start}${trigger.query}` : "";
  const activeIndex = Math.min(highlight.key === queryKey ? highlight.index : 0, Math.max(0, options.length - 1));
  const setActive = (index: number) => setHighlight({ key: queryKey, index });
  const activeOption = popOpen ? options[activeIndex] : undefined;

  /* Field height follows the mirror, so the textarea grows line by line on a short transition instead of jumping. */
  useLayoutEffect(() => {
    const node = mirrorRef.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setFieldHeight(Math.min(MAX_FIELD, Math.max(MIN_FIELD, Math.ceil(node.offsetHeight)))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /* The popover sits above the line being typed and starts near the trigger character. */
  useLayoutEffect(() => {
    if (!popOpen) return;
    const anchor = anchorRef.current;
    const surface = surfaceRef.current;
    if (!anchor || !surface) return;
    const a = anchor.getBoundingClientRect();
    const s = surface.getBoundingClientRect();
    const width = Math.min(300, s.width - 12);
    const left = Math.max(6, Math.min(a.left - s.left - 12, s.width - width - 6));
    setPopPos(current => (current && current.left === left && current.bottom === s.bottom - a.top + 8 ? current : { left, bottom: s.bottom - a.top + 8 }));
  }, [popOpen, trigger?.start, text, fieldHeight]);

  const uploading = attachments.some(a => a.status === "uploading");

  useEffect(() => {
    const created = urls.current;
    return () => { created.forEach(url => URL.revokeObjectURL(url)); };
  }, []);

  const focusInput = useCallback((at?: number) => {
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (at !== undefined) { el.setSelectionRange(at, at); lastCaret.current = at; setCaret(at); }
  }, []);

  /** Replace part of the text through the browser's editing commands, so undo keeps working, with a state fallback. */
  const replace = useCallback((start: number, end: number, insert: string) => {
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(start, end);
    const ok = insert ? document.execCommand("insertText", false, insert) : document.execCommand("delete");
    if (!ok) {
      const next = el.value.slice(0, start) + insert + el.value.slice(end);
      setText(next);
      requestAnimationFrame(() => focusInput(start + insert.length));
    }
    const at = start + insert.length;
    lastCaret.current = at;
    setCaret(at);
  }, [focusInput]);

  const addAttachments = useCallback((items: ComposerAttachment[]) => {
    if (!items.length) return;
    setAttachments(list => [...list, ...items]);
    const failed = items.filter(i => i.status === "error");
    if (failed.length) announce(`${failed.map(f => f.name).join(", ")}: ${failed[0]?.error}`);
    else announce(items.length === 1 ? `Leyendo ${items[0]?.name}` : `Leyendo ${items.length} archivos`);
  }, [announce]);

  /** Solo archivos de texto: se leen aquí y su contenido va dentro del mensaje. */
  const addFiles = useCallback((files: File[]) => {
    const items = files.map(file => {
      const kind = fileKind(file.name, file.type);
      const problem = !TEXT_FILE.test(file.name) ? "Solo archivos de texto" : file.size > MAX_UPLOAD ? "Más de 160 KB" : undefined;
      return {
        id: nextId(), source: "file", kind, name: file.name || "Archivo", size: file.size, file,
        meta: formatBytes(file.size),
        status: problem ? "error" : "uploading", progress: problem ? 0 : .5, error: problem,
      } satisfies ComposerAttachment;
    });
    addAttachments(items);
    for (const item of items) {
      if (item.status === "error" || !item.file) continue;
      item.file.text().then(
        text => setAttachments(list => list.map(a => (a.id === item.id ? { ...a, status: "ready", progress: 1, text, meta: `${text.split(/\r\n|\r|\n/).length} líneas, ${formatBytes(item.size)}` } : a))),
        () => setAttachments(list => list.map(a => (a.id === item.id ? { ...a, status: "error", error: "No se pudo leer" } : a))),
      );
    }
  }, [addAttachments]);

  const fill = useCallback((value: string) => {
    setTokens(knownTokens.filter(t => value.includes(t)));
    const el = inputRef.current;
    if (!el) return;
    replace(0, el.value.length, value);
    if (el.value !== value) setText(value);
  }, [replace, knownTokens]);

  useImperativeHandle(ref, () => ({ focus: () => focusInput(), fill, addFiles }), [focusInput, fill, addFiles]);

  /* ----- Text editing ----- */

  function syncCaret(el: HTMLTextAreaElement) {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === end) {
      // The caret never rests inside a token: arrows hop over it, a click lands on the nearer edge.
      const inside = ranges.find(r => start > r.start && start < r.end);
      if (inside) {
        const step = Math.abs(start - lastCaret.current) <= 1;
        const to = step ? (start > lastCaret.current ? inside.end : inside.start) : (start - inside.start < inside.end - start ? inside.start : inside.end);
        el.setSelectionRange(to, to);
        lastCaret.current = to;
        setCaret(to);
        return;
      }
    }
    lastCaret.current = start;
    setCaret(start);
  }

  function onChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;
    const at = event.target.selectionStart;
    setText(value);
    setTokens(list => list.filter(token => tokenRanges(value, [token]).length));
    // A dismissed popover stays closed only until its trigger is gone.
    if (dismissed !== null && !findTrigger(value, at, tokenRanges(value, tokens))) setDismissed(null);
    lastCaret.current = at;
    setCaret(at);
  }

  function pick(option: Option) {
    if (!trigger) return;
    if (option.command) {
      replace(trigger.start, caret, `${option.command.body}\n`);
      announce(`${option.command.label} insertado`);
      return;
    }
    const token = `@${option.context?.label ?? ""}`;
    setTokens(list => [...list, token]);
    replace(trigger.start, caret, `${token} `);
    announce(`${option.context?.label} añadido como contexto`);
  }

  const hasText = text.trim().length > 0;
  const usable = attachments.filter(a => a.status !== "error");
  const over = text.length > maxLength;
  const sendState: SendState = busy ? "generating" : !hasText && !usable.length ? "empty" : uploading || over || dictation || disabled ? "blocked" : "ready";
  const sendLabel = sendState === "generating" ? "Detener" : sendState === "empty" ? "Enviar" : uploading ? "Enviar, cuando termine de leer" : over ? "El mensaje supera el límite" : disabled ? "Este modelo no está conectado" : "Enviar";

  function submit() {
    if (sendState !== "ready") return;
    const cleanTokens = tokenRanges(text, tokens).map(r => r.text);
    onSubmit({ text: text.trim(), tokens: [...new Set(cleanTokens)], attachments: usable });
    setText("");
    setTokens([]);
    setAttachments([]);
    setCaret(0);
    lastCaret.current = 0;
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    const el = event.currentTarget;
    if (popOpen && trigger) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (options.length) setActive((activeIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
        return;
      }
      if ((event.key === "Enter" || event.key === "Tab") && !event.shiftKey && activeOption) { event.preventDefault(); pick(activeOption); return; }
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setDismissed(trigger.start); return; }
    }
    if (event.key === "Escape") {
      if (dictation) { event.preventDefault(); cancelDictation(); return; }
      if (busy) { event.preventDefault(); onStop(); return; }
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
      return;
    }
    const start = el.selectionStart;
    if (start !== el.selectionEnd) return;
    if (event.key === "Backspace") {
      const range = ranges.find(r => r.end === start);
      if (range) { event.preventDefault(); replace(range.start, range.end, ""); }
    } else if (event.key === "Delete") {
      const range = ranges.find(r => r.start === start);
      if (range) { event.preventDefault(); replace(range.start, range.end, ""); }
    }
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files);
    if (files.length) { event.preventDefault(); addFiles(files); return; }
    const pasted = event.clipboardData.getData("text/plain");
    const lines = pasted.split(/\r\n|\r|\n/).length;
    if (lines < PASTE_LINES && pasted.length < PASTE_CHARS) return;
    event.preventDefault();
    const item: ComposerAttachment = { id: nextId(), source: "paste", kind: "text", name: "Texto pegado", meta: `${lines} ${lines === 1 ? "línea" : "líneas"}`, size: pasted.length, status: "ready", progress: 1, text: pasted };
    setAttachments(list => [...list, item]);
    announce(`Texto largo añadido como adjunto, ${lines} líneas`);
  }

  /* ----- Menú de adjuntar ----- */

  const actions = {
    onUpload: () => fileRef.current?.click(),
    onMention: () => {
      const el = inputRef.current;
      if (!el) return;
      const at = el.selectionStart ?? el.value.length;
      const needsSpace = at > 0 && !/\s/.test(el.value[at - 1] ?? "");
      requestAnimationFrame(() => replace(at, el.selectionEnd ?? at, needsSpace ? " @" : "@"));
    },
    onClosedAfterPick: () => focusInput(),
  };

  function removeAttachment(id: string) {
    setAttachments(list => {
      const item = list.find(a => a.id === id);
      if (item?.thumb?.startsWith("blob:")) { URL.revokeObjectURL(item.thumb); urls.current.delete(item.thumb); }
      if (item) announce(`${item.name} quitado`);
      return list.filter(a => a.id !== id);
    });
    focusInput();
  }

  /* ----- Dictado con el reconocimiento de voz del navegador ----- */

  function insertHeard() {
    const sentence = heard.current.trim();
    heard.current = "";
    setDictation(null);
    if (!sentence) { announce("No se oyó nada"); focusInput(); return; }
    const el = inputRef.current;
    const at = Math.min(caretBeforeDictation.current ?? text.length, el?.value.length ?? 0);
    const before = el?.value.slice(0, at) ?? "";
    const lead = before && !/\s$/.test(before) ? " " : "";
    requestAnimationFrame(() => { replace(at, at, `${lead}${sentence}`); announce(`Insertado: ${sentence}`); });
  }
  function startDictation() {
    const Api = speechApi();
    if (!Api) { announce("Este navegador no permite dictar"); return; }
    const rec = new Api();
    rec.lang = "es-DO";
    rec.continuous = true;
    rec.interimResults = false;
    heard.current = "";
    keepHeard.current = true;
    rec.onresult = event => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const r = event.results[i];
        if (r?.isFinal) heard.current += `${r[0]?.transcript ?? ""} `;
      }
    };
    rec.onerror = event => { if (event.error === "not-allowed") announce("Permite el micrófono para dictar"); };
    rec.onend = () => { recognition.current = null; if (keepHeard.current) insertHeard(); else setDictation(null); };
    recognition.current = rec;
    caretBeforeDictation.current = inputRef.current?.selectionStart ?? text.length;
    rec.start();
    setDictation({ startedAt: Date.now(), phase: "listening" });
    announce("Escuchando");
  }
  function cancelDictation() {
    keepHeard.current = false;
    recognition.current?.abort();
    setDictation(null);
    announce("Dictado cancelado");
    focusInput();
  }
  const finishDictation = useCallback(() => {
    setDictation(current => (current && current.phase === "listening" ? { ...current, phase: "transcribing" } : current));
    recognition.current?.stop();
  }, []);
  useEffect(() => () => recognition.current?.abort(), []);

  /* ----- Render ----- */

  const pressedFocus = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target === event.currentTarget || target.dataset.focusArea !== undefined) { event.preventDefault(); focusInput(); }
  };
  const nearLimit = text.length >= maxLength * .8;
  const limitState = over ? "over" : nearLimit ? "near" : "calm";
  useEffect(() => {
    if (limitState === "near") announce(`Quedan ${(maxLength - text.length).toLocaleString("es-DO")} caracteres`);
    else if (limitState === "over") announce(`Supera el límite de ${maxLength.toLocaleString("es-DO")} caracteres. Acórtalo para enviarlo`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- announce when the limit state changes, not on every keystroke
  }, [limitState]);
  const groups = trigger?.type === "@" ? [...new Set(options.map(o => o.group ?? ""))].map(g => ({ name: g, items: options.filter(o => (o.group ?? "") === g) })).filter(g => g.items.length) : null;
  const optionId = (option: Option) => `${popId}-${option.id}`;

  const renderOption = (option: Option) => {
    const selected = option === activeOption;
    const Icon = option.command ? FileText : null;
    return <div key={option.id} id={optionId(option)} role="option" aria-selected={selected} className={styles.option}
      onMouseDown={event => event.preventDefault()} onClick={() => pick(option)} onMouseMove={() => { if (!selected) setActive(options.indexOf(option)); }}>
      {Icon ? <Icon className={styles.optionGlyph} aria-hidden="true" /> : option.context ? <ContextGlyph kind={option.context.kind} /> : null}
      <span className={styles.optionText}>
        <span className={styles.optionLabel}>{option.command?.label ?? option.context?.label}</span>
        <span className={styles.optionHint}>{option.command?.hint ?? option.context?.meta}</span>
      </span>
    </div>;
  };

  return <div className={styles.composer}>
    <div ref={surfaceRef} className={styles.surface} data-focused={focused || undefined} onMouseDown={pressedFocus}>
      <AnimatePresence initial={false}>
        {attachments.length > 0 && <motion.div key="attachments" className={styles.attachmentsClip}
          initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, height: 0 }} transition={reduced ? { duration: duration.fast } : spring.smooth}>
          <ul className={styles.attachments} aria-label="Attachments">
            <AnimatePresence initial={false} mode="popLayout">
              {attachments.map(item => <AttachmentChip key={item.id} item={item} reduced={reduced} onRemove={removeAttachment} />)}
            </AnimatePresence>
          </ul>
        </motion.div>}
      </AnimatePresence>

      <div className={styles.field} data-focus-area="" data-dictating={dictation ? "" : undefined}>
        <div ref={backdropRef} className={styles.backdrop} aria-hidden="true">
          <div ref={mirrorRef} className={styles.mirror}><Mirror text={text} placeholder={placeholder} ranges={ranges} anchor={popOpen ? trigger?.start ?? null : null} anchorRef={anchorRef} /></div>
        </div>
        <textarea ref={inputRef} className={styles.input} value={text} rows={1} placeholder={placeholder} aria-label="Mensaje"
          aria-describedby={hintId} aria-controls={popOpen ? popId : undefined} aria-activedescendant={activeOption ? optionId(activeOption) : undefined}
          aria-autocomplete="list" readOnly={Boolean(dictation)} spellCheck
          style={{ height: fieldHeight, overflowY: fieldHeight >= MAX_FIELD ? "auto" : "hidden" }}
          onChange={onChange} onKeyDown={onKeyDown} onPaste={onPaste} onSelect={event => syncCaret(event.currentTarget)}
          onScroll={event => { if (backdropRef.current) backdropRef.current.scrollTop = event.currentTarget.scrollTop; }}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
        <span id={hintId} className={styles.srOnly}>Enter envía, Mayúsculas y Enter añade una línea. Escribe barra para comandos y arroba para proyectos.</span>
        <AnimatePresence>
          {dictation && <motion.div key="dictation" className={styles.dictation}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: duration.fast } }}
            transition={{ duration: duration.standard, ease: [...ease.enter] }}>
            <Tooltip content="Cancelar dictado"><button type="button" className={styles.dictationButton} aria-label="Cancelar dictado" onClick={cancelDictation}><X aria-hidden="true" /></button></Tooltip>
            {dictation.phase === "listening"
              ? <Waveform startedAt={dictation.startedAt} speechMs={SPEECH_MS} reduced={reduced} />
              : <span className={styles.transcribing}><TextShimmer>Transcribiendo</TextShimmer></span>}
            <Elapsed from={dictation.startedAt} />
            <Tooltip content="Insertar lo dictado"><button type="button" className={cx(styles.dictationButton, styles.dictationDone)} aria-label="Insertar lo dictado" onClick={finishDictation} disabled={dictation.phase !== "listening"}><Check aria-hidden="true" /></button></Tooltip>
          </motion.div>}
        </AnimatePresence>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.toolGroup}>
          <AttachMenu {...actions} mentionLabel={contexts.length ? "Mencionar un proyecto" : "Mencionar (@)"} />
          {toggle && <ToolChip label={toggle.label} tip={toggle.tip} on={toggle.on} onToggle={toggle.onToggle} />}
          {extra}
        </div>
        <div className={styles.toolGroup}>
          <AnimatePresence initial={false}>
            {nearLimit && <motion.span key="counter" className={styles.counterWrap}
              initial={reduced ? { opacity: 0 } : { opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }} exit={reduced ? { opacity: 0 } : { opacity: 0, width: 0 }}
              transition={reduced ? { duration: duration.fast } : settle}>
              <LimitCounter length={text.length} max={maxLength} />
            </motion.span>}
          </AnimatePresence>
          <ModelMenu models={models} model={model} effort={effort} reduced={reduced} onModel={onModel} onEffort={onEffort} />
          {canDictate && <Tooltip content={dictation ? "Insertar lo dictado" : "Dictar"}>
            <button type="button" className={styles.iconButton} aria-label={dictation ? "Parar y insertar lo dictado" : "Dictar"} aria-pressed={Boolean(dictation)}
              data-live={dictation ? "" : undefined} onClick={() => (dictation ? finishDictation() : startDictation())} disabled={busy && !dictation}>
              <Mic aria-hidden="true" />
            </button>
          </Tooltip>}
          <SendButton state={sendState} progress={progress} progressSeconds={progressSeconds} run={run} label={sendLabel} reduced={reduced} onSend={submit} onStop={onStop} />
        </div>
      </div>

      <AnimatePresence>
        {popOpen && popPos && trigger && <motion.div key={trigger.type} id={popId} role="listbox" aria-label={trigger.type === "/" ? "Comandos" : "Proyectos"}
          className={styles.pop} style={{ left: popPos.left, bottom: popPos.bottom }}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: 4, scale: .99, transition: { duration: duration.instant } }}
          transition={reduced ? { duration: duration.instant } : settle}>
          {groups
            ? groups.length
              ? groups.map(group => <div key={group.name} role="group" aria-label={group.name}>
                  <div className={styles.popGroup} aria-hidden="true">{group.name}</div>
                  {group.items.map(renderOption)}
                </div>)
              : <div className={styles.popEmpty}>Nada coincide con «{trigger.query}»</div>
            : options.map(renderOption)}
        </motion.div>}
      </AnimatePresence>
    </div>
    <input ref={fileRef} type="file" multiple hidden tabIndex={-1} onChange={event => { addFiles(Array.from(event.target.files ?? [])); event.target.value = ""; focusInput(); }} />
  </div>;
});
