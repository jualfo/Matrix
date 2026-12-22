"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { AnimatePresence, Reorder, motion, useDragControls, useReducedMotion } from "motion/react";
import { GripVertical, Plus, X } from "./invoice-studio-icons";
import { ScreenShellMark } from "../../screen-shell/screen-shell";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import { dueDay, formatDay, paidWithNames, stateOf, termLabel, totalsOf } from "./invoice-studio-data";
import type { InvoiceClient, InvoiceItem, InvoiceStudioInfo, PaymentMethod, StudioInvoice } from "./invoice-studio-data";
import { Money, PaymentMark, cx, easeEnter, instant, methodNames } from "./invoice-studio-parts";
import { Button } from "../../button/button";
import styles from "./invoice-studio.module.css";

/* The invoice as the client will receive it. On a draft every field on the page is editable in place, so the
 * editor and the live preview are the same surface; sent and paid invoices render the same page read only. */

const plain = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type PaperProps = {
  invoice: StudioInvoice;
  client: InvoiceClient;
  studio: InvoiceStudioInfo;
  editable: boolean;
  showErrors: boolean;
  onItems: (items: InvoiceItem[], announce?: string) => void;
  onNotes: (notes: string) => void;
  /** Id of a line whose description should take focus once it renders. */
  focusId: string | null;
  onFocused: () => void;
  onAddLine: (afterId?: string) => void;
};

export function InvoicePaper({ invoice, client, studio, editable, showErrors, onItems, onNotes, focusId, onFocused, onAddLine, title = "Factura" }: PaperProps & { title?: string }) {
  const reduce = useReducedMotion();
  const descriptions = useRef(new Map<string, HTMLInputElement>());
  const { subtotal, tax, total } = totalsOf(invoice);
  const state = stateOf(invoice);
  const methods = (Object.keys(invoice.methods) as PaymentMethod[]).filter(method => invoice.methods[method]);
  const online = methods.filter(method => method !== "bank");

  useEffect(() => {
    if (!focusId) return;
    const node = descriptions.current.get(focusId);
    if (node) { node.focus({ preventScroll: false }); onFocused(); }
  }, [focusId, invoice.items, onFocused]);

  const patch = (id: string, change: Partial<InvoiceItem>) => onItems(invoice.items.map(item => item.id === id ? { ...item, ...change } : item));
  const remove = (id: string) => {
    if (invoice.items.length <= 1) return;
    const index = invoice.items.findIndex(item => item.id === id);
    const next = invoice.items.filter(item => item.id !== id);
    onItems(next, "Línea quitada");
    const neighbour = next[Math.max(0, index - 1)];
    requestAnimationFrame(() => descriptions.current.get(neighbour.id)?.focus());
  };
  const move = (id: string, step: number) => {
    const index = invoice.items.findIndex(item => item.id === id);
    const target = index + step;
    if (target < 0 || target >= invoice.items.length) return;
    const next = [...invoice.items];
    [next[index], next[target]] = [next[target], next[index]];
    onItems(next, `Movida a la línea ${target + 1} de ${next.length}`);
  };

  return <article className={styles.paper} aria-label={`${title} ${invoice.number} para ${client.name}`} data-editable={editable ? "" : undefined}>
    <header className={styles.paperHead}>
      <div className={styles.studio}>
        <ScreenShellMark name={studio.name} tone="violet" variant="frame" size={32} />
        <div className={styles.studioText}>
          <span className={styles.studioName}>{studio.name}</span>
          <span className={styles.muted}>{studio.address.join(", ")}</span>
        </div>
      </div>
      <div className={styles.paperTitle}>
        <h2>{title}</h2>
        <span className={styles.muted}>{invoice.number}</span>
      </div>
    </header>

    <div className={styles.paperMeta}>
      <div className={styles.metaBlock}>
        <span className={styles.metaLabel}>Facturar a</span>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={client.id} className={styles.metaStack} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1, transition: reduce ? instant : { duration: motionTokens.duration.fast, ease: easeEnter } }} exit={{ opacity: 0, transition: reduce ? instant : { duration: motionTokens.duration.exit } }}>
            <span className={styles.metaStrong}>{client.name}</span>
            <span>{client.contact}</span>
            <span className={styles.muted}>{client.address[0]}</span>
            <span className={styles.muted}>{client.address[1]}</span>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className={styles.metaBlock}>
        <span className={styles.metaLabel}>Emitida</span>
        <span className={styles.metaStrong}>{formatDay(invoice.issued)}</span>
        <span className={cx(styles.metaLabel, styles.metaGap)}>Vence</span>
        <span className={styles.metaStrong}>{formatDay(dueDay(invoice))}</span>
        <span className={styles.muted}>{termLabel(invoice.terms)}</span>
      </div>
      <div className={cx(styles.metaBlock, styles.metaDue)}>
        <span className={styles.metaLabel}>{state === "paid" ? "Monto cobrado" : "Monto a pagar"}</span>
        <Money value={total} code={invoice.currency} className={styles.dueFigure} />
        {state === "paid" && invoice.paidOn && <span className={styles.paidNote}>Paid {formatDay(invoice.paidOn)} by {paidWithNames[invoice.paidWith ?? "bank"]}</span>}
      </div>
    </div>

    <div className={styles.lines}>
      <div className={styles.linesHead} aria-hidden="true">
        <span />
        <span>Descripción</span>
        <span className={styles.end}>Cant.</span>
        <span className={styles.end}>Precio</span>
        <span className={styles.end}>Importe</span>
        <span />
      </div>
      {editable
        ? <Reorder.Group as="div" axis="y" values={invoice.items} onReorder={items => onItems(items)} className={styles.lineList} aria-label="Líneas">
          <AnimatePresence initial={false}>
            {invoice.items.map((item, index) => <LineRow key={item.id} code={invoice.currency} item={item} index={index} count={invoice.items.length} invalid={showErrors && !item.description.trim()}
              inputRef={node => { if (node) descriptions.current.set(item.id, node); else descriptions.current.delete(item.id); }}
              onPatch={change => patch(item.id, change)} onRemove={() => remove(item.id)} onMove={step => move(item.id, step)} onEnter={() => onAddLine(item.id)} />)}
          </AnimatePresence>
        </Reorder.Group>
        : <div className={styles.lineList} role="list" aria-label="Líneas">
          {invoice.items.map(item => <div key={item.id} className={styles.line} role="listitem">
            <span />
            <span className={styles.lineText}>{item.description}</span>
            <span className={cx(styles.lineText, styles.end, styles.tabular)}><span className={styles.narrowLabel}>Cant. </span>{item.quantity}</span>
            <span className={cx(styles.lineText, styles.end, styles.tabular)}><span className={styles.narrowLabel}>× </span>${plain.format(item.rate)}</span>
            <span className={cx(styles.lineAmount, styles.tabular)}>${plain.format(item.quantity * item.rate)}</span>
            <span />
          </div>)}
        </div>}
      {editable && <Button variant="secondary" size="sm" type="button" className={styles.addLine} data-ss-action="" onClick={() => onAddLine()}><Plus size={15} strokeWidth={1.75} aria-hidden="true" />Añadir línea</Button>}
    </div>

    <div className={styles.paperBottom}>
      <div className={styles.notes}>
        <span className={styles.metaLabel}>Notas</span>
        {editable
          ? <textarea className={styles.notesInput} value={invoice.notes} rows={3} aria-label="Notas para el cliente" onChange={event => onNotes(event.target.value)} />
          : <p className={styles.notesText}>{invoice.notes}</p>}
      </div>
      <dl className={styles.totals}>
        <div><dt>Subtotal</dt><dd><Money value={subtotal} code={invoice.currency} /></dd></div>
        <div><dt>{invoice.taxRate ? `ITBIS ${invoice.taxRate}%` : "Exento de ITBIS"}</dt><dd><Money value={tax} code={invoice.currency} /></dd></div>
        <div className={styles.totalRow}><dt>Total</dt><dd><Money value={total} code={invoice.currency} /></dd></div>
      </dl>
    </div>

    <footer className={styles.paperFoot}>
      {online.length > 0 && <div className={styles.payRow}>
        <span className={styles.metaLabel}>Pago en línea</span>
        <span className={styles.payMarks}>
          <AnimatePresence initial={false} mode="popLayout">
            {online.map(method => <motion.span key={method} className={styles.payMark} title={methodNames[method]}
              initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1, transition: reduce ? instant : { duration: motionTokens.duration.fast } }} exit={{ opacity: 0, transition: reduce ? instant : { duration: motionTokens.duration.exit } }}>
              <PaymentMark method={method} size={14} /><span>{method === "card" ? "Tarjeta" : methodNames[method]}</span>
            </motion.span>)}
          </AnimatePresence>
        </span>
        <span className={cx(styles.muted, styles.payLink)}>pay.northstar.studio/{invoice.number.toLowerCase()}</span>
      </div>}
      {invoice.methods.bank && <div className={styles.payRow}>
        <span className={styles.metaLabel}>Transferencia</span>
        <span className={styles.muted}>{studio.bank}</span>
      </div>}
      {methods.length === 0 && <div className={styles.payRow}><span className={styles.muted}>Los datos de pago van en el correo.</span></div>}
      <div className={styles.payRow}><span className={styles.muted}>Questions about this invoice: {studio.email}</span></div>
    </footer>
  </article>;
}

/* ------------------------------------------------------------------ One editable line */

type LineProps = {
  item: InvoiceItem; index: number; count: number; invalid: boolean;
  inputRef: (node: HTMLInputElement | null) => void;
  onPatch: (change: Partial<InvoiceItem>) => void; onRemove: () => void; onMove: (step: number) => void; onEnter: () => void;
};

function LineRow({ item, index, count, invalid, inputRef, onPatch, onRemove, onMove, onEnter, code }: LineProps & { code?: string }) {
  const reduce = useReducedMotion();
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const n = index + 1;
  const onKeys = (event: ReactKeyboardEvent) => {
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) { event.preventDefault(); onMove(event.key === "ArrowUp" ? -1 : 1); }
  };
  return <Reorder.Item as="div" value={item} dragListener={false} dragControls={controls} className={styles.lineSlot} data-dragging={dragging ? "" : undefined}
    onDragStart={() => setDragging(true)} onDragEnd={() => setDragging(false)}
    initial={reduce ? false : { height: 0, opacity: 0 }}
    animate={{ height: "auto", opacity: 1 }}
    exit={reduce ? { opacity: 0, transition: instant } : { height: 0, opacity: 0, transition: { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.exit } } }}
    transition={reduce ? instant : { default: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: easeEnter } }}>
    <div className={styles.line} onKeyDown={onKeys}>
      <button type="button" className={styles.handle} aria-label={`Mover la línea ${n} de ${count}. Usa las flechas.`}
        onPointerDown={event => { event.preventDefault(); controls.start(event); }}
        onKeyDown={event => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); onMove(event.key === "ArrowUp" ? -1 : 1); } }}>
        <GripVertical size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <input ref={inputRef} className={styles.cellInput} value={item.description} placeholder="Describe el trabajo" aria-label={`Descripción de la línea ${n}`} aria-invalid={invalid || undefined} data-invalid={invalid ? "" : undefined}
        onChange={event => onPatch({ description: event.target.value })}
        onKeyDown={event => {
          if (event.key === "Enter") { event.preventDefault(); onEnter(); }
          if (event.key === "Backspace" && !item.description && count > 1) { event.preventDefault(); onRemove(); }
        }} />
      <NumberCell value={item.quantity} label={`Cantidad de la línea ${n}`} narrowLabel="Cant." min={0} max={999} decimals={0} onCommit={quantity => onPatch({ quantity })} />
      <NumberCell value={item.rate} label={`Precio de la línea ${n}`} narrowLabel="×" prefix={code === "USD" ? "US$" : "RD$"} min={0} max={1_000_000} decimals={2} onCommit={rate => onPatch({ rate })} />
      <span className={cx(styles.lineAmount, styles.tabular)} aria-label={`Importe de la línea ${n}`}><Money value={item.quantity * item.rate} code={code} /></span>
      <Button variant="ghost" size="sm" type="button" className={styles.removeLine} aria-label={`Quitar la línea ${n}`} disabled={count <= 1} onClick={onRemove}><X size={14} strokeWidth={1.75} aria-hidden="true" /></Button>
    </div>
  </Reorder.Item>;
}

/** A text field for a number: shows the formatted value at rest, the raw value while typing, and commits valid numbers as you type. */
function NumberCell({ value, label, narrowLabel, prefix, min, max, decimals, onCommit }: { value: number; label: string; narrowLabel: string; prefix?: string; min: number; max: number; decimals: number; onCommit: (value: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  // Select the raw value in the same frame it replaces the formatted one, so the first keystroke always replaces it.
  const selectNext = useRef<HTMLInputElement | null>(null);
  useLayoutEffect(() => { selectNext.current?.select(); selectNext.current = null; });
  const shown = text ?? (decimals ? `${prefix ?? ""}${plain.format(value)}` : String(value));
  return <label className={styles.numberCell}>
    <span className={styles.narrowLabel} aria-hidden="true">{narrowLabel}</span>
    <input className={cx(styles.cellInput, styles.numberInput)} inputMode={decimals ? "decimal" : "numeric"} value={shown} aria-label={label}
      onFocus={event => { setText(String(value)); selectNext.current = event.currentTarget; }}
      onChange={event => {
        const raw = event.target.value.replace(/[^0-9.]/g, "");
        setText(raw);
        const parsed = Number(raw);
        if (raw.trim() !== "" && Number.isFinite(parsed)) onCommit(clamp(decimals ? Math.round(parsed * 100) / 100 : Math.floor(parsed), min, max));
      }}
      onKeyDown={event => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          if (event.altKey) return;
          event.preventDefault();
          const step = (event.key === "ArrowUp" ? 1 : -1) * (decimals ? (event.shiftKey ? 100 : 10) : 1);
          const next = clamp(value + step, min, max);
          onCommit(next);
          setText(String(next));
        }
      }}
      onBlur={() => setText(null)} />
  </label>;
}
