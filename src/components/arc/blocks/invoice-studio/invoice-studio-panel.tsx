"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BellRing, Check, Send, X } from "./invoice-studio-icons";
import { Button } from "../../button/button";
import { Checkbox } from "../../checkbox/checkbox";
import { Input } from "../../input/input";
import SegmentedControl from "../../segmented-control/segmented-control";
import { Select } from "../../select/select";
import { Switch } from "../../switch/switch";
import { Textarea } from "../../textarea/textarea";
import { ScreenShellButton } from "../../screen-shell/screen-shell";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import { curOf, dueDay, formatDay, money, paidWithNames, stateOf, termLabel, totalsOf } from "./invoice-studio-data";
import type { InvoiceClient, PaymentMethod, StudioInvoice } from "./invoice-studio-data";
import { ClientMark, EventGlyph, PaymentMark, cx, easeEnter, easeExit, instant, methodDetails, methodNames, useEdgeFade } from "./invoice-studio-parts";
import styles from "./invoice-studio.module.css";

const termOptions = [{ value: "0", label: "Al recibir" }, { value: "15", label: "15 días" }, { value: "30", label: "30 días" }, { value: "45", label: "45 días" }];
const taxOptions = [{ value: "0", label: "Ninguno" }, { value: "6", label: "6%" }, { value: "8.875", label: "8.875%" }];
const methodOrder: PaymentMethod[] = ["card", "applePay", "googlePay", "bank"];

type PanelProps = {
  invoice: StudioInvoice;
  client: InvoiceClient;
  clients: InvoiceClient[];
  onUpdate: (patch: Partial<StudioInvoice>) => void;
};

/** The right panel: the settings that shape the invoice (client, terms, tax, payment methods, reminders) and its history. */
export function DetailsPanel({ invoice, client, clients, onUpdate }: PanelProps) {
  const reduce = useReducedMotion();
  const scroller = useEdgeFade<HTMLDivElement>();
  const editable = invoice.status === "draft";
  const state = stateOf(invoice);
  const setMethod = (method: PaymentMethod, on: boolean) => {
    const methods = { ...invoice.methods, [method]: on };
    // Apple Pay and Google Pay settle through the Stripe card account, so they switch off with it.
    if (method === "card" && !on) { methods.applePay = false; methods.googlePay = false; }
    onUpdate({ methods });
  };

  return <div ref={scroller} className={styles.panelScroll}>
    <AnimatePresence initial={false} mode="popLayout">
      <motion.div key={invoice.id} className={styles.panelBody} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1, transition: reduce ? instant : { duration: motionTokens.duration.fast, ease: easeEnter } }} exit={{ opacity: 0, transition: reduce ? instant : { duration: motionTokens.duration.exit } }}>
        <div className={styles.panelHead}>
          <h3>{invoice.number}</h3>
          <span className={styles.muted}>{editable ? "Borrador, sin enviar" : state === "paid" ? `Cobrada ${formatDay(invoice.paidOn ?? invoice.issued)}` : `Emitida ${formatDay(invoice.issued)}`}</span>
        </div>

        {editable
          ? <div className={cx(styles.field, styles.arcField)}>
            <Select label="Cliente" value={client.id} options={clients.map(option => ({ value: option.id, label: option.name, icon: <ClientMark client={option} size={16} /> }))} description={`${client.contact}, ${client.email}`} onValueChange={clientId => onUpdate({ clientId })} />
          </div>
          : <section className={styles.field} aria-label="Cliente">
            <span className={styles.fieldLabel}>Cliente</span>
            <div className={styles.clientStatic}>
              <ClientMark client={client} size={28} />
              <span className={styles.pickerText}><span className={styles.truncate}>{client.name}</span><span className={cx(styles.muted, styles.truncate)}>{client.contact}, {client.email}</span></span>
            </div>
          </section>}

        {state === "paid" && invoice.paidOn && <section className={styles.field} aria-label="Cobro">
          <span className={styles.fieldLabel}>Cobro</span>
          <div className={styles.paidCard}>
            <span className={styles.paidAmount}>{money(totalsOf(invoice).total, curOf(invoice))}</span>
            <span className={styles.muted}>Received {formatDay(invoice.paidOn)} by {paidWithNames[invoice.paidWith ?? "bank"]}</span>
          </div>
        </section>}

        <section className={styles.field} aria-label="Plazo de pago">
          <span className={styles.fieldLabel}>Plazo de pago</span>
          {editable && <SegmentedControl label="Plazo de pago" options={termOptions} value={String(invoice.terms)} onValueChange={terms => onUpdate({ terms: Number(terms) })} fullWidth className={styles.segmented} />}
          <span className={styles.fieldNote}>{editable ? "Vence" : `${termLabel(invoice.terms)}, due`} {formatDay(dueDay(invoice))}</span>
        </section>

        <section className={styles.field} aria-label="ITBIS">
          <span className={styles.fieldLabel}>ITBIS</span>
          {editable
            ? <SegmentedControl label="ITBIS" options={taxOptions} value={String(invoice.taxRate)} onValueChange={taxRate => onUpdate({ taxRate: Number(taxRate) })} fullWidth className={styles.segmented} />
            : <span className={styles.fieldNote}>{invoice.taxRate ? `${invoice.taxRate}% on ${money(totalsOf(invoice).subtotal, curOf(invoice))}` : "Exento de ITBIS"}</span>}
        </section>

        <section className={styles.field} aria-label="Formas de pago">
          <span className={styles.fieldLabel}>Formas de pago</span>
          <div className={styles.methodList}>
            {methodOrder.filter(method => editable || invoice.methods[method]).map(method => {
              const needsCard = (method === "applePay" || method === "googlePay") && !invoice.methods.card;
              return <div key={method} className={styles.methodRow} data-off={!invoice.methods[method] ? "" : undefined}>
                <span className={styles.methodMark}><PaymentMark method={method} size={15} /></span>
                <span className={styles.methodText}><span>{methodNames[method]}</span><span className={styles.muted}>{needsCard ? "Activa primero el pago con tarjeta" : methodDetails[method]}</span></span>
                {editable && <Switch aria-label={methodNames[method]} checked={invoice.methods[method]} disabled={needsCard} onCheckedChange={on => setMethod(method, on)} className={styles.switch} />}
              </div>;
            })}
            {!editable && !methodOrder.some(method => invoice.methods[method]) && <span className={styles.fieldNote}>Datos de pago por correo</span>}
          </div>
        </section>

        {state !== "paid" && <section className={styles.field} aria-label="Recordatorios">
          <div className={styles.methodRow}>
            <BellRing size={16} className={styles.muted} />
            <span className={styles.methodText}><span>Recordatorios automáticos</span><span className={styles.muted}>3 days before and on the due date</span></span>
            <Switch aria-label="Recordatorios automáticos" checked={invoice.reminders} onCheckedChange={reminders => onUpdate({ reminders })} className={styles.switch} />
          </div>
        </section>}

        <section className={styles.field} aria-label="Actividad">
          <span className={styles.fieldLabel}>Actividad</span>
          <ol className={styles.timeline}>
            <AnimatePresence initial={false}>
              {invoice.activity.map(event => <motion.li key={event.id} className={styles.event}
                initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
                transition={reduce ? instant : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: easeEnter } }}>
                <span className={styles.eventInner}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {event.avatar ? <img src={event.avatar} alt="" className={styles.eventAvatar} /> : <EventGlyph text={event.text} />}
                  <span className={styles.eventText}><span>{event.text}</span><span className={styles.muted}>{event.when}</span></span>
                </span>
              </motion.li>)}
            </AnimatePresence>
          </ol>
        </section>
      </motion.div>
    </AnimatePresence>
  </div>;
}

/* ------------------------------------------------------------------ Send dialog */

type SendProps = {
  invoice: StudioInvoice;
  client: InvoiceClient;
  studioName: string;
  onClose: () => void;
  onSend: (details: { to: string; message: string; attachPdf: boolean; copyMe: boolean }) => Promise<void>;
};

/** A modal over the page area: the email the client receives. Focus moves in, stays in, and returns to the trigger on close. */
export function SendDialog({ invoice, client, studioName, onClose, onSend }: SendProps) {
  const reduce = useReducedMotion();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const toField = useRef<HTMLInputElement>(null);
  const total = totalsOf(invoice).total;
  const [to, setTo] = useState(client.email);
  const [message, setMessage] = useState(`Hi ${client.contact.split(" ")[0]},\n\nHere is invoice ${invoice.number} for ${money(total, curOf(invoice))}, due ${formatDay(dueDay(invoice))}. You can pay online from the link in this email.\n\nThanks,\nEmma`);
  const [attachPdf, setAttachPdf] = useState(true);
  const [copyMe, setCopyMe] = useState(false);
  const [phase, setPhase] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { toField.current?.focus(); toField.current?.select(); }, []);

  const submit = async () => {
    if (phase !== "idle") return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) { setError("Escribe un correo válido"); toField.current?.focus(); return; }
    setError(null);
    setPhase("sending");
    try {
      await onSend({ to: to.trim(), message, attachPdf, copyMe });
      setPhase("sent");
      window.setTimeout(onClose, reduce ? 300 : 650);
    } catch {
      setPhase("idle");
      setError("No se pudo enviar la factura. Inténtalo de nuevo.");
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (phase !== "sending") onClose(); return; }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); void submit(); return; }
    if (event.key !== "Tab") return;
    const focusable = [...(box.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not([type=hidden]), textarea") ?? [])];
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  return <motion.div className={styles.overlay} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: reduce ? instant : { duration: motionTokens.duration.fast } }} exit={{ opacity: 0, transition: reduce ? instant : { duration: motionTokens.duration.exit } }}
    onPointerDown={event => { if (event.target === event.currentTarget && phase !== "sending") onClose(); }}>
    <motion.div ref={box} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} className={styles.dialog} onKeyDown={onKeyDown}
      initial={reduce ? false : { opacity: 0, y: 8, scale: .98 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: reduce ? instant : { ...motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, ease: easeEnter } } }}
      exit={{ opacity: 0, y: reduce ? 0 : 4, scale: reduce ? 1 : .99, transition: reduce ? instant : { duration: motionTokens.duration.exit, ease: easeExit } }}>
      <div className={styles.dialogHead}>
        <h3 id={`${id}-title`}>Enviar {invoice.number}</h3>
        <ScreenShellButton variant="ghost" icon={X} iconOnly aria-label="Cerrar" onClick={onClose} disabled={phase === "sending"} />
      </div>
      <div className={cx(styles.dialogBody, styles.arcField)}>
        <Input ref={toField} label="To" type="email" value={to} error={error ?? undefined} autoComplete="off" spellCheck={false}
          onChange={event => { setTo(event.target.value); setError(null); }} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void submit(); } }} />
        <div className={styles.formRow}>
          <span className={styles.formLabel}>Asunto</span>
          <span className={styles.subject}>Invoice {invoice.number} from {studioName}, {money(total, curOf(invoice))}</span>
        </div>
        <Textarea label="Mensaje" value={message} rows={7} onChange={event => setMessage(event.target.value)} />
        <div className={styles.checks}>
          <Checkbox label="Adjuntar el PDF" checked={attachPdf} onCheckedChange={next => setAttachPdf(next === true)} />
          <Checkbox label="Enviarme una copia" checked={copyMe} onCheckedChange={next => setCopyMe(next === true)} />
        </div>
      </div>
      <div className={styles.dialogFoot}>
        <span className={styles.muted}>Se envía desde tu correo conectado.</span>
        <Button variant="secondary" size="sm" onClick={onClose} disabled={phase === "sending"}>Cancelar</Button>
        <Button variant="primary" size="sm" className={styles.sendButton} loading={phase === "sending"} aria-disabled={phase === "sent" || undefined} onClick={() => void submit()}>
          {phase === "sent" ? <><Check size={16} strokeWidth={1.75} aria-hidden="true" />Enviada</> : <><Send size={16} strokeWidth={1.75} aria-hidden="true" />Enviar factura</>}
        </Button>
      </div>
    </motion.div>
  </motion.div>;
}

type ConfirmProps = {
  title: string;
  confirmLabel: string;
  /** Destructive confirms use the danger button; everything else confirms with the accent primary. */
  destructive?: boolean;
  note?: string;
  children?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
};

/** A small modal that asks before a consequential action: recording a payment, deleting a draft, emailing a reminder.
 *  It shares the send dialog's surface, traps focus, closes on Escape or a press outside, and focuses the confirm button. */
export function ConfirmDialog({ title, confirmLabel, destructive, note, children, onConfirm, onClose }: ConfirmProps) {
  const reduce = useReducedMotion();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  useEffect(() => { confirm.current?.focus(); }, []);

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); return; }
    if (event.key !== "Tab") return;
    const focusable = [...(box.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not([type=hidden]), [role=radio][tabindex='0']") ?? [])];
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  return <motion.div className={styles.overlay} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: reduce ? instant : { duration: motionTokens.duration.fast } }} exit={{ opacity: 0, transition: reduce ? instant : { duration: motionTokens.duration.exit } }}
    onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.div ref={box} role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} className={cx(styles.dialog, styles.confirm)} onKeyDown={onKeyDown}
      initial={reduce ? false : { opacity: 0, y: 8, scale: .98 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: reduce ? instant : { ...motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, ease: easeEnter } } }}
      exit={{ opacity: 0, y: reduce ? 0 : 4, scale: reduce ? 1 : .99, transition: reduce ? instant : { duration: motionTokens.duration.exit, ease: easeExit } }}>
      <div className={styles.dialogHead}>
        <h3 id={`${id}-title`}>{title}</h3>
        <ScreenShellButton variant="ghost" icon={X} iconOnly aria-label="Cerrar" onClick={onClose} />
      </div>
      {children && <div className={cx(styles.dialogBody, styles.confirmBody)}>{children}</div>}
      <div className={styles.dialogFoot}>
        <span className={styles.muted}>{note}</span>
        <Button variant="secondary" size="sm" onClick={onClose}>Cancelar</Button>
        <Button ref={confirm} variant={destructive ? "danger" : "primary"} size="sm" onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </motion.div>
  </motion.div>;
}
