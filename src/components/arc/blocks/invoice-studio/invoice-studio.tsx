"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowDown, ArrowUp, BellRing, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock3, CopyPlus, Download, FilePen, Files, HandCoins, Link2, Plus, Send, Settings, Trash2, Wallet, X,
  Convert, Eye, FileCheck, FileEdit, InvoiceDoc, Printer, QuoteDoc,
} from "./invoice-studio-icons";
import { AnimatedCounter } from "../../animated-counter/animated-counter";
import { SearchField } from "../../search-field/search-field";
import { Tooltip } from "../../tooltip/tooltip";
import { ScreenShell, ScreenShellButton, ScreenShellMark, useScreenShell } from "../../screen-shell/screen-shell";
import type { ScreenShellNavItem, ScreenShellSection } from "../../screen-shell/screen-shell";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import {
  NOW_LABEL, TODAY, compactMoney, curOf, inDop, sumOf, type Amount, dueDay, dueText, formatDay, invoiceClients, money, paidWithNames, setStudioCurrency, stateNames, stateOf, studioInfo, studioInvoices, totalsOf, viewer as demoViewer,
} from "./invoice-studio-data";
import type { InvoiceClient, InvoiceItem, InvoiceState, InvoiceStudioInfo, PaidWith, StudioInvoice } from "./invoice-studio-data";
import { InvoicePaper } from "./invoice-studio-paper";
import { ConfirmDialog, DetailsPanel, SendDialog } from "./invoice-studio-panel";
import SegmentedControl from "../../segmented-control/segmented-control";
import { ClientMark, LiveText, StatusTag, cx, easeEnter, easeExit, instant, useEdgeFade } from "./invoice-studio-parts";
import { Button } from "../../button/button";
import styles from "./invoice-studio.module.css";

export type { InvoiceClient, InvoiceItem, InvoiceStudioInfo, StudioInvoice } from "./invoice-studio-data";
export { invoiceClients, studioInvoices } from "./invoice-studio-data";

/** A parsed line, passed to onSave. */
export type InvoiceLine = { description: string; quantity: number; rate: number };

export interface InvoiceStudioProps {
  /** Called with the selected draft's parsed lines when it autosaves and every line has a description. Awaited; a thrown error shows a save error. */
  onSave?: (lines: InvoiceLine[], invoice: StudioInvoice) => void | Promise<void>;
  /** Every invoice in the studio. Defaults to the sample studio's twelve invoices. */
  invoices?: StudioInvoice[];
  /** Clients that invoices bill. Defaults to seven sample clients. */
  clients?: InvoiceClient[];
  /** The business that sends the invoices: name, address, bank line and billing email. */
  studio?: InvoiceStudioInfo;
  /** The invoice that opens first. Default "ns-1049", a draft. */
  defaultInvoiceId?: string;
  /** Called when an invoice is sent from the send dialog. Awaited; a thrown error keeps the dialog open with an error. Without it sending is simulated. */
  onSend?: (invoice: StudioInvoice, details: { to: string; message: string; attachPdf: boolean; copyMe: boolean }) => void | Promise<void>;
  /** Called when a payment is recorded on an open or overdue invoice. */
  onRecordPayment?: (invoice: StudioInvoice) => void;
  /** Moneda de los importes (DOP o USD). */
  currency?: string;
  /** Quien usa el estudio (nombre, correo y avatar). */
  viewer?: { name: string; email: string; avatar?: string };
  /** Crear una factura nueva o duplicar una: si se pasa, no se crea un borrador local. */
  onNew?: (base?: StudioInvoice) => void;
  /** Borrar un borrador. Lanza un error para cancelarlo. */
  onDeleteDraft?: (invoice: StudioInvoice) => void | Promise<void>;
  /** Enviar un recordatorio de pago. */
  onRemind?: (invoice: StudioInvoice) => void | Promise<void>;
  onSettings?: () => void;
  /** Cómo se llama el documento: factura o cotización. */
  noun?: { one: string; many: string };
  /** Cambiar entre facturas y cotizaciones (barra lateral). */
  modes?: { id: string; label: string; count?: number; active: boolean }[];
  onMode?: (id: string) => void;
  /** URL del PDF real (con QR de la DGII) de un documento, o null si no hay. */
  pdfHref?: (invoice: StudioInvoice) => string | null;
  /** Vista previa fiel del documento (el PDF real). */
  renderPreview?: (invoice: StudioInvoice) => ReactNode;
  /** Emitir un borrador (e-CF y DGII o interna). */
  onIssue?: (invoice: StudioInvoice) => void | Promise<void>;
  issueLabel?: string;
  /** Convertir una cotización en factura. */
  onConvert?: (invoice: StudioInvoice) => void | Promise<void>;
  className?: string;
}

type View = "all" | "drafts" | "open" | "overdue" | "paid" | `client:${string}`;
type Notice = { id: number; text: string; undo?: () => void; tone?: "error" };
type SaveState = "saved" | "saving" | "invalid" | "error";

const groupOrder: InvoiceState[] = ["overdue", "open", "draft", "paid"];
type Confirming = { kind: "record" | "delete" | "remind"; id: string; done?: () => void };
const payOptions = [{ value: "bank", label: "Transferencia" }, { value: "card", label: "Tarjeta" }, { value: "check", label: "Cheque" }];
const groupNames: Record<InvoiceState, string> = { overdue: "Overdue", open: "Open", draft: "Drafts", paid: "Paid" };
const viewStates: Partial<Record<View, InvoiceState>> = { drafts: "draft", open: "open", overdue: "overdue", paid: "paid" };

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
const numberOf = (invoice: StudioInvoice) => Number(invoice.number.replace(/\D/g, "")) || 0;

function sortInGroup(state: InvoiceState) {
  return (a: StudioInvoice, b: StudioInvoice) => {
    if (state === "paid") return (b.paidOn ?? "").localeCompare(a.paidOn ?? "");
    if (state === "draft") return numberOf(b) - numberOf(a);
    return dueDay(a).localeCompare(dueDay(b));
  };
}

function toCsv(rows: StudioInvoice[], clientOf: (id: string) => InvoiceClient) {
  const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const head = ["Número", "Cliente", "Estado", "Emitida", "Vence", "Total"].map(quote).join(",");
  return [head, ...rows.map(invoice => [invoice.number, clientOf(invoice.clientId).name, stateNames[stateOf(invoice)], invoice.issued, dueDay(invoice), totalsOf(invoice).total.toFixed(2)].map(quote).join(","))].join("\n");
}

/* ------------------------------------------------------------------------------------------------
 * Screen
 * ---------------------------------------------------------------------------------------------- */

export function InvoiceStudio({ onSave, invoices: initialInvoices = studioInvoices, clients = invoiceClients, studio = studioInfo, defaultInvoiceId = "ns-1049", onSend, onRecordPayment, currency = "DOP", viewer = demoViewer, onNew, onDeleteDraft, onRemind, onSettings, noun = { one: "factura", many: "facturas" }, modes, onMode, pdfHref, renderPreview, onIssue, issueLabel = "Emitir", onConvert, className }: InvoiceStudioProps) {
  setStudioCurrency(currency);
  const N = { one: noun.one, many: noun.many, One: cap(noun.one), Many: cap(noun.many) };
  const [invoices, setInvoices] = useState(initialInvoices);
  const [selectedId, setSelectedId] = useState(() => initialInvoices.some(invoice => invoice.id === defaultInvoiceId) ? defaultInvoiceId : initialInvoices[0]?.id ?? "");
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const [payMethod, setPayMethod] = useState<PaidWith>("bank");
  const confirmTrigger = useRef<HTMLElement | null>(null);
  const [focusLine, setFocusLine] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [save, setSave] = useState<{ id: string; state: SaveState } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pane, setPane] = useState<"list" | "doc">("doc");
  const saveTimer = useRef<number | undefined>(undefined);
  const noticeTimer = useRef<number | undefined>(undefined);
  const sequence = useRef(100);
  const sendTrigger = useRef<HTMLElement | null>(null);

  const clientOf = useCallback((id: string) => clients.find(client => client.id === id) ?? clients[0], [clients]);
  const selected = invoices.find(invoice => invoice.id === selectedId) ?? invoices[0];

  useEffect(() => () => { window.clearTimeout(saveTimer.current); window.clearTimeout(noticeTimer.current); }, []);

  const notify = useCallback((next: Omit<Notice, "id">) => {
    window.clearTimeout(noticeTimer.current);
    setNotice({ ...next, id: ++sequence.current });
    noticeTimer.current = window.setTimeout(() => setNotice(null), next.undo ? 6000 : 4000);
  }, []);

  /* ---------------------------------------------------------------- Derived */

  const states = useMemo(() => new Map(invoices.map(invoice => [invoice.id, stateOf(invoice)])), [invoices]);
  const counts = useMemo(() => {
    const result: Record<InvoiceState, number> = { draft: 0, open: 0, overdue: 0, paid: 0 };
    for (const state of states.values()) result[state]++;
    return result;
  }, [states]);
  const sums = useMemo(() => {
    const total = (invoice: StudioInvoice) => totalsOf(invoice).total;
    const pending = invoices.filter(invoice => ["open", "overdue"].includes(states.get(invoice.id)!));
    const late = invoices.filter(invoice => states.get(invoice.id) === "overdue");
    const paid = invoices.filter(invoice => states.get(invoice.id) === "paid" && invoice.paidOn?.startsWith(TODAY.slice(0, 7)));
    return { pending: sumOf(pending, total), overdue: sumOf(late, total), collected: sumOf(paid, total), payments: paid.length };
  }, [invoices, states]);

  // What each client still owes. Clients are ordered once by what they owed when the screen opened, overdue first, so the order
  // carries the weight instead of a rank number, and recording a payment changes a figure without moving the rows under the pointer.
  const balances = useCallback((list: StudioInvoice[]) => clients.map(client => {
    const mine = list.filter(invoice => invoice.clientId === client.id);
    const owedList = mine.filter(invoice => ["open", "overdue"].includes(stateOf(invoice)));
    const lateList = mine.filter(invoice => stateOf(invoice) === "overdue");
    const total = (invoice: StudioInvoice) => totalsOf(invoice).total;
    const owedAmount = sumOf(owedList, total);
    // Para ordenar se compara en pesos; para mostrar, en la moneda de sus facturas.
    return {
      client,
      owed: owedList.reduce((sum, invoice) => sum + inDop(invoice, total(invoice)), 0),
      late: lateList.reduce((sum, invoice) => sum + inDop(invoice, total(invoice)), 0),
      owedAmount,
      lateAmount: sumOf(lateList, total),
      drafts: mine.filter(invoice => stateOf(invoice) === "draft").length,
    };
  }), [clients]);
  const [ledgerOrder] = useState(() => balances(initialInvoices).sort((a, b) => b.late - a.late || b.owed - a.owed || a.client.name.localeCompare(b.client.name)).map(row => row.client.id));
  const receivables = useMemo(() => {
    const rows = balances(invoices);
    const rank = (id: string) => { const index = ledgerOrder.indexOf(id); return index < 0 ? ledgerOrder.length : index; };
    return rows.sort((a, b) => rank(a.client.id) - rank(b.client.id));
  }, [balances, invoices, ledgerOrder]);

  const visible = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return invoices.filter(invoice => {
      const state = states.get(invoice.id)!;
      if (view.startsWith("client:")) { if (invoice.clientId !== view.slice(7)) return false; }
      else if (view !== "all" && viewStates[view] !== state) return false;
      if (!words.length) return true;
      const client = clientOf(invoice.clientId);
      const haystack = [invoice.number, client.name, client.contact, money(totalsOf(invoice).total, curOf(invoice)), ...invoice.items.map(item => item.description)].join(" ").toLowerCase();
      return words.every(word => haystack.includes(word));
    });
  }, [invoices, states, view, query, clientOf]);

  const groups = useMemo(() => groupOrder.map(state => ({ state, rows: visible.filter(invoice => states.get(invoice.id) === state).sort(sortInGroup(state)) })).filter(group => group.rows.length), [visible, states]);
  const ordered = useMemo(() => groups.flatMap(group => group.rows), [groups]);

  const viewLabel = view.startsWith("client:") ? clientOf(view.slice(7)).name : { all: "Todas las facturas", drafts: "Borradores", open: "Pendientes", overdue: "Vencidas", paid: "Cobradas" }[view as Exclude<View, `client:${string}`>];

  /* ---------------------------------------------------------------- Changes */

  const latest = useRef(invoices);
  useEffect(() => { latest.current = invoices; }, [invoices]);
  const scheduleSave = useCallback((id: string) => {
    window.clearTimeout(saveTimer.current);
    setSave({ id, state: "saving" });
    saveTimer.current = window.setTimeout(() => {
      const invoice = latest.current.find(item => item.id === id);
      if (!invoice || invoice.status !== "draft") { setSave(null); return; }
      if (invoice.items.some(item => !item.description.trim())) { setSave({ id, state: "invalid" }); return; }
      const lines = invoice.items.map(item => ({ description: item.description.trim(), quantity: item.quantity, rate: item.rate }));
      Promise.resolve().then(() => onSave?.(lines, invoice)).then(() => setSave({ id, state: "saved" }), () => setSave({ id, state: "error" }));
    }, 700);
  }, [onSave]);

  const update = useCallback((id: string, patch: Partial<StudioInvoice>) => {
    setInvoices(current => current.map(invoice => invoice.id === id ? { ...invoice, ...patch } : invoice));
    const target = invoices.find(invoice => invoice.id === id);
    if (target?.status === "draft") scheduleSave(id);
  }, [invoices, scheduleSave]);

  const select = useCallback((id: string, openDoc = false) => {
    setSelectedId(id);
    setShowErrors(false);
    if (openDoc) setPane("doc");
  }, []);

  const navigate = useCallback((id: string) => {
    if (id.startsWith("mode:")) { onMode?.(id.slice(5)); return; }
    if (id === "ecf-settings") { onSettings?.(); return; }
    setView(id as View);
    setPane("list");
  }, [onMode, onSettings]);

  const nextNumber = () => Math.max(0, ...invoices.map(numberOf)) + 1;

  const createDraft = (base?: StudioInvoice) => {
    if (onNew) { onNew(base); return; }
    const n = nextNumber();
    const clientId = base?.clientId ?? (view.startsWith("client:") ? view.slice(7) : clients[0].id);
    const lineId = `n${++sequence.current}`;
    const draft: StudioInvoice = {
      id: `ns-${n}`, number: `NS-${n}`, clientId, status: "draft", issued: TODAY, terms: base?.terms ?? 30, taxRate: base?.taxRate ?? 0,
      items: base ? base.items.map(item => ({ ...item, id: `n${++sequence.current}` })) : [{ id: lineId, description: "", quantity: 1, rate: 0 }],
      notes: base?.notes ?? "Gracias por su confianza.",
      methods: base?.methods ?? { card: true, applePay: true, googlePay: true, bank: true }, reminders: true,
      activity: [{ id: `e${++sequence.current}`, text: base ? `${viewer.name} duplicó ${base.number}` : `${viewer.name} creó este borrador`, when: NOW_LABEL, avatar: viewer.avatar }],
    };
    setInvoices(current => [draft, ...current]);
    if (view !== "all" && view !== "drafts" && view !== `client:${clientId}`) setView("drafts");
    setQuery("");
    select(draft.id, true);
    if (!base) setFocusLine(lineId);
    notify({ text: base ? `${draft.number} creada a partir de ${base.number}` : `${draft.number} creada` });
  };

  const removeDraft = async (invoice: StudioInvoice) => {
    if (onDeleteDraft) {
      try { await onDeleteDraft(invoice); } catch (e) { notify({ text: e instanceof Error ? e.message : "No se pudo borrar", tone: "error" }); return; }
    }
    const index = invoices.indexOf(invoice);
    const position = ordered.findIndex(item => item.id === invoice.id);
    const neighbour = ordered[position + 1] ?? ordered[position - 1];
    setInvoices(current => current.filter(item => item.id !== invoice.id));
    if (neighbour) select(neighbour.id);
    setPane("list");
    notify({
      text: `${invoice.number} borrada`,
      undo: onDeleteDraft ? undefined : () => { setInvoices(current => { const next = [...current]; next.splice(index, 0, invoice); return next; }); select(invoice.id); setNotice(null); },
    });
  };

  const openSend = (trigger: HTMLElement) => {
    const blank = selected.items.find(item => !item.description.trim());
    if (blank) { setShowErrors(true); setFocusLine(blank.id); notify({ text: "Describe cada línea antes de enviar", tone: "error" }); return; }
    if (totalsOf(selected).total <= 0) { notify({ text: "Pon un monto antes de enviar", tone: "error" }); return; }
    sendTrigger.current = trigger;
    setSending(true);
  };

  const closeSend = () => { setSending(false); requestAnimationFrame(() => sendTrigger.current?.focus()); };

  const send = async (details: { to: string; message: string; attachPdf: boolean; copyMe: boolean }) => {
    const before = selected;
    if (onSend) await onSend(before, details);
    else await new Promise(resolve => window.setTimeout(resolve, 700));
    const event = { id: `e${++sequence.current}`, text: `Enviada a ${details.to}`, when: NOW_LABEL, avatar: viewer.avatar };
    setInvoices(current => current.map(invoice => invoice.id === before.id ? { ...invoice, status: "sent", issued: TODAY, activity: [event, ...invoice.activity] } : invoice));
    window.clearTimeout(saveTimer.current);
    setSave(null);
    notify({ text: `${before.number} enviada a ${details.to}`, undo: () => { setInvoices(current => current.map(invoice => invoice.id === before.id ? before : invoice)); setNotice(null); } });
  };

  const recordPayment = (invoice: StudioInvoice, method: PaidWith = "bank") => {
    const event = { id: `e${++sequence.current}`, text: `${viewer.name} registró un cobro por ${paidWithNames[method]}`, when: NOW_LABEL, avatar: viewer.avatar };
    const paid: StudioInvoice = { ...invoice, status: "paid", paidOn: TODAY, paidWith: method, activity: [event, ...invoice.activity] };
    setInvoices(current => current.map(item => item.id === invoice.id ? paid : item));
    onRecordPayment?.(paid);
    notify({ text: `${money(totalsOf(invoice).total, curOf(invoice))} cobrados en ${invoice.number}`, undo: () => { setInvoices(current => current.map(item => item.id === invoice.id ? invoice : item)); setNotice(null); } });
  };

  const remind = async (invoice: StudioInvoice) => {
    const client = clientOf(invoice.clientId);
    if (onRemind) {
      try { await onRemind(invoice); } catch (e) { notify({ text: e instanceof Error ? e.message : "No se pudo enviar", tone: "error" }); return; }
    }
    const event = { id: `e${++sequence.current}`, text: `Recordatorio enviado a ${client.email}`, when: NOW_LABEL, avatar: viewer.avatar };
    setInvoices(current => current.map(item => item.id === invoice.id ? { ...item, activity: [event, ...item.activity] } : item));
    notify({ text: `Recordatorio enviado a ${client.contact}.` });
  };

  // Recording a payment, deleting a draft and emailing a reminder each ask first in a small confirm dialog.
  const ask = (next: Confirming) => {
    confirmTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (next.kind === "record") setPayMethod("bank");
    setConfirming(next);
  };
  const closeConfirm = () => { setConfirming(null); requestAnimationFrame(() => { if (confirmTrigger.current?.isConnected) confirmTrigger.current.focus(); }); };
  const runConfirm = () => {
    if (!confirming) return;
    const invoice = invoices.find(item => item.id === confirming.id);
    setConfirming(null);
    if (!invoice) return;
    if (confirming.kind === "record") recordPayment(invoice, payMethod);
    if (confirming.kind === "delete") removeDraft(invoice);
    if (confirming.kind === "remind") { remind(invoice); confirming.done?.(); }
    requestAnimationFrame(() => { if (confirmTrigger.current?.isConnected) confirmTrigger.current.focus(); });
  };
  const confirmInvoice = confirming ? invoices.find(item => item.id === confirming.id) : undefined;
  const confirmClient = confirmInvoice ? clientOf(confirmInvoice.clientId) : undefined;

  const exportCsv = () => {
    const blob = new Blob([toCsv(ordered, clientOf)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `facturas-${TODAY}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify({ text: `${ordered.length} ${ordered.length === 1 ? "factura exportada" : "facturas exportadas"} a CSV` });
  };

  /* ---------------------------------------------------------------- Shell config */

  const nav: ScreenShellNavItem[] = [
    { id: "all", label: "Todas", icon: Files, count: invoices.length },
    { id: "drafts", label: "Borradores", icon: FilePen, count: counts.draft },
    { id: "open", label: "Pendientes", icon: Clock3, count: counts.open },
    { id: "overdue", label: "Vencidas", icon: CircleAlert, count: counts.overdue },
    { id: "paid", label: "Cobradas", icon: CircleCheck, count: counts.paid },
  ];
  const sections: ScreenShellSection[] = [...(modes?.length ? [{
    id: "docs", label: "Documentos", collapsible: false,
    items: [
      ...modes.map(m => ({ id: `mode:${m.id}`, label: m.label, icon: m.id === "quotes" ? QuoteDoc : InvoiceDoc, count: m.count })),
      ...(onSettings ? [{ id: "ecf-settings", label: "e-CF y DGII", icon: Settings }] : []),
    ],
  } as ScreenShellSection] : []), {
    id: "receivables", label: "Clientes", icon: HandCoins, items: [],
    content: <Receivables rows={receivables} pending={sums.pending} overdue={sums.overdue} view={view} onView={navigate} />,
  }];

  if (!selected) return null;
  const selectedClient = clientOf(selected.clientId);
  const extras: Extras = { N, pdfHref, renderPreview, onIssue, issueLabel, onConvert, notify: (text: string, tone?: "error") => notify({ text, tone }) };

  return <StudioExtras.Provider value={extras}><div className={cx(styles.root, className)}>
    <ScreenShell
      search={false}
      className={styles.shell}
      aria-label={N.Many}
      workspace={{
        name: studio.name, detail: (codes => codes.size > 1 ? "Facturación en RD$ y US$" : `Facturación en ${[...codes][0] === "USD" ? "US$" : "RD$"}`)(new Set(invoices.map(curOf))), mark: <ScreenShellMark name={studio.name} tone="violet" variant="frame" size={22} />,
        actions: [
          { id: "new", label: `Nueva ${N.one}`, icon: Plus, shortcut: "N", onSelect: () => createDraft() },
          { id: "export", label: "Exportar a CSV", icon: Download, onSelect: exportCsv },
        ],
      }}
      account={{
        name: viewer.name, detail: viewer.email, avatar: viewer.avatar,
        menu: [
          { id: "settings", label: "Ajustes de e-CF y DGII", icon: Settings, onSelect: () => (onSettings ? onSettings() : notify({ text: "Ajustes no disponibles aquí" })) },
        ],
      }}
      nav={nav}
      sections={sections}
      activeId={view}
      onNavigate={navigate}
      header={{
        breadcrumbs: pane === "doc" ? [{ id: "invoices", label: N.Many, onSelect: () => setPane("list") }] : [],
        title: pane === "doc" ? selectedClient.name : viewLabel,
        meta: <span className={styles.headerMeta}>{ordered.length} {ordered.length === 1 ? N.one : N.many}</span>,
        actions: <HeaderActions editing={pane === "doc"} onExport={exportCsv} onNew={() => createDraft()} newLabel={`Nueva ${N.one}`} />,
      }}
      rightPanel={{ label: `Detalle de la ${N.one}`, defaultOpen: false, defaultWidth: 312, minWidth: 280, maxWidth: 420, content: <DetailsPanel invoice={selected} client={selectedClient} clients={clients} onUpdate={patch => update(selected.id, patch)} /> }}
      sidebarFooter={<Collected amount={sums.collected} payments={sums.payments} active={view === "paid"} onSelect={() => navigate("paid")} />}
      scroll={false}
      padding="none"
    >
      <Workspace
        view={view} pane={pane} setPane={setPane}
        query={query} setQuery={setQuery}
        groups={groups} ordered={ordered} states={states} selected={selected} onSelect={select} clientOf={clientOf}
        studio={studio} save={save?.id === selected.id ? save.state : "saved"} showErrors={showErrors}
        focusLine={focusLine} onFocused={() => setFocusLine(null)}
        onItems={(items, say) => { update(selected.id, { items }); if (say) setAnnouncement(say); }}
        onNotes={notes => update(selected.id, { notes })}
        onAddLine={afterId => {
          const id = `n${++sequence.current}`;
          const items = [...selected.items];
          const at = afterId ? items.findIndex(item => item.id === afterId) + 1 : items.length;
          items.splice(at, 0, { id, description: "", quantity: 1, rate: 0 });
          update(selected.id, { items });
          setFocusLine(id);
        }}
        onSend={openSend} onRecord={() => ask({ kind: "record", id: selected.id })} onRemind={done => ask({ kind: "remind", id: selected.id, done })}
        onDuplicate={() => createDraft(selected)} onDelete={() => ask({ kind: "delete", id: selected.id })} onNew={() => createDraft()}
        onCopyFailed={() => notify({ text: "No se pudo copiar el enlace", tone: "error" })}
        notice={notice} onDismissNotice={() => setNotice(null)}
        dialog={<AnimatePresence>
          {sending && <SendDialog key="send" invoice={selected} client={selectedClient} studioName={studio.name} onClose={closeSend} onSend={send} />}
          {confirming?.kind === "record" && confirmInvoice && confirmClient && <ConfirmDialog key="record" title={`Registrar cobro de ${confirmInvoice.number}`} confirmLabel="Registrar cobro" onConfirm={runConfirm} onClose={closeConfirm}>
            <div className={styles.confirmSummary}>
              <span className={styles.confirmAmount}>{money(totalsOf(confirmInvoice).total, curOf(confirmInvoice))}</span>
              <span className={styles.confirmMeta}>De {confirmClient.name}, marcada como cobrada hoy</span>
            </div>
            <SegmentedControl label="Cobrado por" options={payOptions} value={payMethod} onValueChange={value => setPayMethod(value as PaidWith)} fullWidth className={styles.segmented} />
          </ConfirmDialog>}
          {confirming?.kind === "delete" && confirmInvoice && confirmClient && <ConfirmDialog key="delete" title={`Borrar ${confirmInvoice.number}`} confirmLabel="Borrar borrador" destructive onConfirm={runConfirm} onClose={closeConfirm}>
            <p>The {money(totalsOf(confirmInvoice).total, curOf(confirmInvoice))} draft for {confirmClient.name} is removed. You can undo right after.</p>
          </ConfirmDialog>}
          {confirming?.kind === "remind" && confirmInvoice && confirmClient && <ConfirmDialog key="remind" title="Enviar un recordatorio" confirmLabel="Enviar recordatorio" note="Se envía desde tu correo" onConfirm={runConfirm} onClose={closeConfirm}>
            <p>Email {confirmClient.contact} at {confirmClient.email} about {money(totalsOf(confirmInvoice).total, curOf(confirmInvoice))}, due {formatDay(dueDay(confirmInvoice))}.</p>
          </ConfirmDialog>}
        </AnimatePresence>}
      />
      <LiveText>{announcement}</LiveText>
    </ScreenShell>
  </div></StudioExtras.Provider>;
}

type Extras = {
  N?: { one: string; many: string; One: string; Many: string };
  pdfHref?: (invoice: StudioInvoice) => string | null;
  renderPreview?: (invoice: StudioInvoice) => ReactNode;
  onIssue?: (invoice: StudioInvoice) => void | Promise<void>;
  issueLabel?: string;
  onConvert?: (invoice: StudioInvoice) => void | Promise<void>;
  notify?: (text: string, tone?: "error") => void;
};
const StudioExtras = createContext<Extras>({});
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Vista previa del borrador (el PDF real) en lugar de la página editable. */
const PreviewContext = createContext<{ preview: boolean; setPreview: (v: boolean) => void }>({ preview: false, setPreview: () => {} });

function HeaderActions({ editing, onExport, onNew, newLabel }: { editing: boolean; onExport: () => void; onNew: () => void; newLabel: string }) {
  const { size } = useScreenShell();
  const phone = size === "phone";
  return <>
    <Tooltip content="Exportar la lista a CSV" side="bottom"><ScreenShellButton variant="ghost" icon={Files} iconOnly aria-label="Exportar la lista a CSV" onClick={onExport} /></Tooltip>
    <ScreenShellButton variant={editing ? "secondary" : "primary"} icon={Plus} iconOnly={phone} aria-label={phone ? newLabel : undefined} onClick={onNew}>{phone ? null : newLabel}</ScreenShellButton>
  </>;
}

/* ------------------------------------------------------------------------------------------------
 * Page: the list beside the invoice
 * ---------------------------------------------------------------------------------------------- */

type WorkspaceProps = {
  view: View;
  pane: "list" | "doc"; setPane: (pane: "list" | "doc") => void;
  query: string; setQuery: (query: string) => void;
  groups: { state: InvoiceState; rows: StudioInvoice[] }[]; ordered: StudioInvoice[]; states: Map<string, InvoiceState>;
  selected: StudioInvoice; onSelect: (id: string, openDoc?: boolean) => void; clientOf: (id: string) => InvoiceClient;
  studio: InvoiceStudioInfo; save: SaveState; showErrors: boolean; focusLine: string | null; onFocused: () => void;
  onItems: (items: InvoiceItem[], announce?: string) => void; onNotes: (notes: string) => void; onAddLine: (afterId?: string) => void;
  onSend: (trigger: HTMLElement) => void; onRecord: () => void; onRemind: (done: () => void) => void; onDuplicate: () => void; onDelete: () => void; onNew: () => void; onCopyFailed: () => void;
  notice: Notice | null; onDismissNotice: () => void;
  dialog: ReactNode;
};

function Workspace(props: WorkspaceProps) {
  const { pane, setPane, selected, onSelect, onNew } = props;
  const [previewOf, setPreviewOf] = useState<string | null>(null);
  const previewCtx = useMemo(() => ({ preview: previewOf === selected.id, setPreview: (v: boolean) => setPreviewOf(v ? selected.id : null) }), [previewOf, selected.id]);
  const { N } = useContext(StudioExtras);
  const page = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const docTitle = useRef<HTMLHeadingElement>(null);
  const [narrow, setNarrow] = useState(false);
  const [ledger, setLedger] = useState(false);

  useLayoutEffect(() => {
    const element = page.current;
    if (!element) return;
    if (element.closest(":root")) {
      setLedger(true);
      setNarrow(true);
      return;
    }
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 680));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Slash searches the list and N starts a new invoice, unless someone is typing or a dialog is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target) || document.querySelector("[aria-modal='true']")) return;
      if (event.key === "/") { event.preventDefault(); setPane("list"); requestAnimationFrame(() => search.current?.focus()); }
      if (event.key === "n" || event.key === "N") { event.preventDefault(); onNew(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNew, setPane]);

  const open = (id: string) => {
    onSelect(id, true);
    requestAnimationFrame(() => docTitle.current?.focus({ preventScroll: true }));
  };

  return <PreviewContext.Provider value={previewCtx}><div ref={page} className={styles.page} data-pane={narrow ? pane : undefined}>
    <InvoiceList key={props.view} {...props} ledger={ledger} search={search} onOpen={open} narrow={narrow} />
    <section className={styles.doc} aria-label={`${N?.One ?? "Factura"} ${selected.number}`}>
      <DocBar {...props} narrow={narrow} titleRef={docTitle} onBack={() => { setPane("list"); requestAnimationFrame(() => search.current?.focus()); }} />
      <DocBody {...props} />
      <NoticeBar notice={props.notice} onDismiss={props.onDismissNotice} />
    </section>
    {props.dialog}
  </div></PreviewContext.Provider>;
}

/* ------------------------------------------------------------------ List */

const ledgerColumns = [
  { key: "client", label: "Cliente" }, { key: "number", label: "Número" },
  { key: "issued", label: "Emitida" }, { key: "due", label: "Vence" },
  { key: "status", label: "Estado" }, { key: "amount", label: "Monto" },
] as const;
type LedgerKey = typeof ledgerColumns[number]["key"];
const pageSize = 6;

function InvoiceList({ ledger, query, setQuery, groups, ordered, states, selected, onSelect, clientOf, search, onOpen, narrow }: WorkspaceProps & { ledger: boolean; search: RefObject<HTMLInputElement | null>; onOpen: (id: string) => void; narrow: boolean }) {
  const scroller = useEdgeFade<HTMLDivElement>();
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const [sort, setSort] = useState<{ key: LedgerKey; descending: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return ordered;
    const value = (invoice: StudioInvoice) => {
      switch (sort.key) {
        case "client": return clientOf(invoice.clientId).name;
        case "number": return numberOf(invoice);
        case "issued": return invoice.issued;
        case "due": return dueDay(invoice);
        case "status": return groupOrder.indexOf(states.get(invoice.id)!);
        case "amount": return inDop(invoice, totalsOf(invoice).total);
      }
    };
    return [...ordered].sort((a, b) => {
      const x = value(a), y = value(b);
      const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.descending ? -order : order;
    });
  }, [ordered, sort, clientOf, states]);
  const lastPage = Math.max(0, Math.ceil(sorted.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const start = ledger ? currentPage * pageSize : 0;
  const visibleRows = ledger ? sorted.slice(start, start + pageSize) : ordered;
  const tabStop = visibleRows.some(invoice => invoice.id === selected.id) ? selected.id : visibleRows[0]?.id;
  const total = useMemo(() => sumOf(ordered, invoice => totalsOf(invoice).total), [ordered]);
  const pendingFocus = useRef<string | null>(null);

  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: 0, behavior: "instant" });
    if (pendingFocus.current) {
      rows.current.get(pendingFocus.current)?.focus();
      pendingFocus.current = null;
    }
  }, [currentPage, sort, query, scroller]);

  const focusRow = (index: number) => {
    const target = sorted[index];
    if (!target) return;
    if (!narrow) onSelect(target.id);
    if (ledger && Math.floor(index / pageSize) !== currentPage) {
      pendingFocus.current = target.id;
      setPage(Math.floor(index / pageSize));
      return;
    }
    const node = rows.current.get(target.id);
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (event: ReactKeyboardEvent) => {
    const index = sorted.findIndex(invoice => invoice.id === (document.activeElement as HTMLElement | null)?.dataset.id);
    const next = event.key === "ArrowDown" ? index + 1 : event.key === "ArrowUp" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? ordered.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    focusRow(Math.max(0, Math.min(sorted.length - 1, next)));
  };

  return <section className={styles.list} aria-label="Facturas">
    <div className={styles.listTop} data-ss-toolbar="">
      <div className={styles.search}>
        <SearchField ref={search} label="Buscar facturas" placeholder="Buscar facturas" value={query} onValueChange={value => { setPage(0); setQuery(value); }} aria-keyshortcuts="/" autoComplete="off" spellCheck={false}
          onKeyDown={event => {
            if (event.key === "Escape") { event.stopPropagation(); if (query) { event.preventDefault(); setQuery(""); } else event.currentTarget.blur(); }
            if ((event.key === "ArrowDown" || event.key === "Enter") && ordered[0]) { event.preventDefault(); focusRow(0); }
          }} />
      </div>
      {ledger && ordered.length > 0 && <span className={styles.resultTotal}>
        {ordered.length} {ordered.length === 1 ? "documento" : "documentos"}<span>{money(total.value, total.code)}</span>
      </span>}
    </div>
    {ledger && ordered.length > 0 && <div className={styles.columns}>
      {ledgerColumns.map(({ key, label }) => {
        const active = sort?.key === key;
        const Arrow = active && sort.descending ? ArrowDown : ArrowUp;
        return <Button key={key} type="button" variant="ghost" size="sm" className={styles[key]} data-ss-sort="" data-active={active || undefined} aria-pressed={active}
          aria-label={active ? `${label}, sorted ${sort.descending ? "descending" : "ascending"}` : `Ordenar por ${label.toLowerCase()}`}
          onClick={() => {
            setSort(active && sort.descending ? null : { key, descending: active });
            setPage(0);
          }}>
          {key === "amount" && <Arrow size={14} />}{label}{key !== "amount" && <Arrow size={14} />}
        </Button>;
      })}
    </div>}

    <div ref={scroller} className={styles.listScroll}>
      {groups.length === 0
        ? <div className={styles.empty}>
          <p>{query ? `Ninguna factura coincide con «${query.trim()}»` : "Aún no hay facturas aquí"}</p>
          {query && <Button variant="ghost" size="sm" type="button" className={styles.textButton} onClick={() => setQuery("")}>Borrar búsqueda</Button>}
        </div>
        : <div role="listbox" aria-label="Facturas" className={styles.groups} onKeyDown={onKeyDown}>
          {(ledger ? [{ state: "ledger" as const, rows: visibleRows }] : groups).map(group => <div key={group.state} role={ledger ? "presentation" : "group"} aria-labelledby={ledger ? undefined : `group-${group.state}`} className={styles.group}>
            {group.state !== "ledger" && <div className={styles.groupHead} id={`group-${group.state}`}>
              <span>{groupNames[group.state]}</span>
              <span className={styles.muted}>{group.rows.length}</span>
              <span className={cx(styles.muted, styles.groupSum)}>{(a => money(a.value, a.code))(sumOf(group.rows, invoice => totalsOf(invoice).total))}</span>
            </div>}
            {group.rows.map((invoice, rowIndex) => {
              const client = clientOf(invoice.clientId);
              const state = states.get(invoice.id)!;
              const on = invoice.id === selected.id;
              return <button key={invoice.id} ref={node => { if (node) rows.current.set(invoice.id, node); else rows.current.delete(invoice.id); }} type="button" role="option" aria-selected={on}
                data-id={invoice.id} tabIndex={invoice.id === tabStop ? 0 : -1} className={styles.row} aria-posinset={ledger ? start + rowIndex + 1 : undefined} aria-setsize={ledger ? ordered.length : undefined} data-selected={on ? "" : undefined}
                onClick={() => onOpen(invoice.id)}
                onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(invoice.id); } }}>
                {ledger ? <>
                  <span className={styles.client}><ClientMark client={client} size={24} /><span className={styles.truncate}>{client.name}</span></span>
                  <span className={styles.number}>{invoice.number}</span>
                  <span className={styles.issued}>{formatDay(invoice.issued)}</span>
                  <span className={styles.due}>{formatDay(dueDay(invoice))}</span>
                  <span className={styles.status}><StatusTag state={state} /></span>
                  <span className={styles.amount}>{money(totalsOf(invoice).total, curOf(invoice))}</span>
                </> : <><ClientMark client={client} size={30} />
                <span className={styles.rowMain}>
                  <span className={styles.rowLine}><span className={styles.truncate}>{client.name}</span><span className={styles.rowAmount}>{money(totalsOf(invoice).total, curOf(invoice))}</span></span>
                  <span className={styles.rowLine}>
                    <span className={cx(styles.muted, styles.truncate)}>{invoice.number}</span>
                    <span className={styles.rowDue} data-state={state}>{dueText(invoice)}</span>
                  </span>
                </span></>}
              </button>;
            })}
          </div>)}
        </div>}
      {ledger && lastPage > 0 && <nav className={styles.pages} aria-label="Páginas de facturas">
        <span aria-live="polite">{start + 1}–{start + visibleRows.length} of {ordered.length}</span>
        <ScreenShellButton icon={ChevronLeft} iconOnly aria-label="Página anterior" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} />
        <ScreenShellButton icon={ChevronRight} iconOnly aria-label="Página siguiente" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)} />
      </nav>}
    </div>
  </section>;
}

/* ------------------------------------------------------------------ Invoice toolbar and page */

function DocBar({ selected, states, save, narrow, titleRef, onBack, onSend, onRecord, onRemind, onDuplicate, onDelete, onCopyFailed }: WorkspaceProps & { narrow: boolean; titleRef: RefObject<HTMLHeadingElement | null>; onBack: () => void }) {
  const reduce = useReducedMotion();
  const state = states.get(selected.id) ?? stateOf(selected);
  const { N, pdfHref, renderPreview, onIssue, issueLabel, onConvert, notify } = useContext(StudioExtras);
  const { preview, setPreview } = useContext(PreviewContext);
  const pdf = pdfHref?.(selected) ?? null;
  const [busy, setBusy] = useState<"issue" | "convert" | null>(null);
  const run = async (kind: "issue" | "convert", fn?: (inv: StudioInvoice) => void | Promise<void>) => {
    if (!fn || busy) return;
    setBusy(kind);
    try { await fn(selected); } catch (error) { notify?.(error instanceof Error ? error.message : "No se pudo completar", "error"); } finally { setBusy(null); }
  };
  const [copied, setCopied] = useState(false);
  const [reminded, setReminded] = useState<string | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  const remindTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => { window.clearTimeout(copyTimer.current); window.clearTimeout(remindTimer.current); }, []);

  const copy = async () => {
    try {
      if (!pdf) throw new Error("sin enlace");
      await navigator.clipboard.writeText(new URL(pdf, window.location.href).toString());
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch { onCopyFailed(); }
  };
  const remindNow = () => {
    const id = selected.id;
    onRemind(() => {
      setReminded(id);
      window.clearTimeout(remindTimer.current);
      remindTimer.current = window.setTimeout(() => setReminded(null), 2400);
    });
  };
  // One crossfade per swap: the new glyph settles from 0.9 on the snappy spring while the old one fades out faster.
  const swap = {
    initial: reduce ? false : { opacity: 0, scale: .9 }, animate: { opacity: 1, scale: 1, transition: reduce ? instant : { ...motionTokens.spring.snappy, opacity: { duration: motionTokens.duration.fast, ease: easeEnter } } },
    exit: { opacity: 0, transition: reduce ? instant : { duration: motionTokens.duration.exit, ease: easeExit } },
  };
  const sent = reminded === selected.id;
  const saveText = { saved: "Guardado", saving: "Guardando", invalid: "Describe cada línea para guardar", error: "No se pudo guardar" }[save];

  return <div className={styles.docBar} data-ss-toolbar="">
    {narrow && <ScreenShellButton variant="ghost" icon={ChevronLeft} iconOnly aria-label="Volver a las facturas" onClick={onBack} />}
    <div className={styles.docTitle}>
      <h2 ref={titleRef} tabIndex={-1}>{selected.number}</h2>
      <StatusTag state={state} />
      {selected.status === "draft" && <span className={styles.saveState} data-state={save} aria-live="polite">
        {save === "saved" && <Check size={14} strokeWidth={1.75} aria-hidden="true" />}{saveText}
      </span>}
    </div>
    <div className={styles.docActions}>
      {selected.status === "draft" && renderPreview && <Tooltip content={preview ? "Volver a editar" : "Ver como quedará"} side="bottom">
        <ScreenShellButton variant="ghost" icon={preview ? FileEdit : Eye} iconOnly aria-label={preview ? "Volver a editar" : "Vista previa"} aria-pressed={preview} onClick={() => setPreview(!preview)} />
      </Tooltip>}
      {pdf && <Tooltip content="Descargar PDF" side="bottom">
        <ScreenShellButton variant="ghost" icon={Download} iconOnly aria-label="Descargar PDF" onClick={() => downloadFile(pdf, `${selected.number}.pdf`)} />
      </Tooltip>}
      {pdf && <Tooltip content="Formato térmico (rollo)" side="bottom">
        <ScreenShellButton variant="ghost" icon={Printer} iconOnly aria-label="Descargar formato térmico" onClick={() => downloadFile(`${pdf}${pdf.includes("?") ? "&" : "?"}formato=termica`, `${selected.number}-termica.pdf`)} />
      </Tooltip>}
      {pdf && <Tooltip content={copied ? "Enlace copiado" : "Copiar enlace"} side="bottom">
        <ScreenShellButton variant="ghost" className={styles.iconOnly} aria-label={copied ? "Enlace copiado" : "Copiar enlace"} onClick={() => void copy()}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={copied ? "done" : "copy"} {...swap} className={styles.iconSwap}>{copied ? <Check size={16} strokeWidth={1.75} aria-hidden="true" /> : <Link2 size={16} strokeWidth={1.75} aria-hidden="true" />}</motion.span>
          </AnimatePresence>
        </ScreenShellButton>
      </Tooltip>}
      <Tooltip content="Duplicar" side="bottom"><ScreenShellButton variant="ghost" icon={CopyPlus} iconOnly aria-label={`Duplicar ${N?.one ?? "factura"}`} onClick={onDuplicate} /></Tooltip>
      {selected.status !== "draft" && <Tooltip content="Enviar por correo" side="bottom"><ScreenShellButton variant="ghost" icon={Send} iconOnly aria-label="Enviar por correo" onClick={event => onSend(event.currentTarget)} /></Tooltip>}
      {state === "draft" && <Tooltip content="Borrar borrador" side="bottom"><ScreenShellButton variant="ghost" icon={Trash2} iconOnly aria-label="Borrar borrador" onClick={onDelete} /></Tooltip>}
      {!onConvert && (state === "open" || state === "overdue") && <ScreenShellButton variant="secondary" className={narrow ? styles.iconOnly : styles.remindButton} aria-label={narrow ? (sent ? "Recordatorio enviado" : "Enviar recordatorio") : undefined} onClick={() => { if (!sent) remindNow(); }} aria-disabled={sent || undefined}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={sent ? "sent" : "remind"} {...swap} className={styles.buttonLabel}>
            {sent ? <><Check size={16} strokeWidth={1.75} aria-hidden="true" />{!narrow && "Recordatorio enviado"}</> : <><BellRing size={16} strokeWidth={1.75} aria-hidden="true" />{!narrow && "Enviar recordatorio"}</>}
          </motion.span>
        </AnimatePresence>
      </ScreenShellButton>}
      {onConvert && <ScreenShellButton variant="primary" icon={Convert} className={styles.primaryAction} disabled={busy === "convert"} onClick={() => void run("convert", onConvert)}><span>{busy === "convert" ? "Creando factura…" : <>Facturar<span className={styles.longAction}> cotización</span></>}</span></ScreenShellButton>}
      {!onConvert && state === "draft" && (onIssue
        ? <ScreenShellButton variant="primary" icon={FileCheck} className={styles.primaryAction} disabled={busy === "issue"} onClick={() => void run("issue", onIssue)}><span>{busy === "issue" ? "Emitiendo…" : issueLabel}</span></ScreenShellButton>
        : <ScreenShellButton variant="primary" icon={Send} className={styles.primaryAction} onClick={event => onSend(event.currentTarget)}><span>Enviar<span className={styles.longAction}> {N?.one ?? "factura"}</span></span></ScreenShellButton>)}
      {!onConvert && (state === "open" || state === "overdue") && <ScreenShellButton variant="primary" icon={Wallet} className={styles.primaryAction} onClick={onRecord}><span>Cobrar<span className={styles.longAction}> factura</span></span></ScreenShellButton>}
    </div>
  </div>;
}

function DocBody({ selected, clientOf, studio, showErrors, focusLine, onFocused, onItems, onNotes, onAddLine }: WorkspaceProps) {
  const reduce = useReducedMotion();
  const { renderPreview, N } = useContext(StudioExtras);
  const { preview } = useContext(PreviewContext);
  const real = renderPreview && (selected.status !== "draft" || preview);
  const scroller = useEdgeFade<HTMLDivElement>();
  const client = clientOf(selected.clientId);
  return <div ref={scroller} className={styles.docScroll}>
    <AnimatePresence initial={false} mode="popLayout">
      <motion.div key={`${selected.id}-${real ? "pdf" : "edit"}`} className={styles.paperWrap}
        initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1, transition: reduce ? instant : { duration: motionTokens.duration.standard, ease: easeEnter } }}
        exit={{ opacity: 0, transition: reduce ? instant : { duration: motionTokens.duration.exit } }}>
        {real ? <div className={styles.realDoc}>{renderPreview(selected)}</div> : <InvoicePaper invoice={selected} client={client} studio={studio} editable={selected.status === "draft"} showErrors={showErrors}
          onItems={onItems} onNotes={onNotes} focusId={focusLine} onFocused={onFocused} onAddLine={onAddLine} title={N?.One} />}
        <p className={styles.paperCaption}>
          {selected.status === "draft" ? (real ? "Así quedará el documento. Pulsa el lápiz para seguir editando." : "Edita la página directamente. Cuando esté lista, emítela.") : `Emitida ${formatDay(selected.issued)}, vence ${formatDay(dueDay(selected))}`}
        </p>
      </motion.div>
    </AnimatePresence>
  </div>;
}

function NoticeBar({ notice, onDismiss }: { notice: Notice | null; onDismiss: () => void }) {
  const reduce = useReducedMotion();
  return <div className={styles.noticeSlot} role="status" aria-live="polite">
    <AnimatePresence>
      {notice && <motion.div key={notice.id} className={styles.notice} data-tone={notice.tone}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: reduce ? instant : { duration: motionTokens.duration.standard, ease: easeEnter } }}
        exit={{ opacity: 0, y: reduce ? 0 : 4, transition: reduce ? instant : { duration: motionTokens.duration.exit, ease: easeExit } }}>
        {notice.tone === "error" ? <CircleAlert size={15} strokeWidth={1.75} aria-hidden="true" /> : <Check size={15} strokeWidth={2} aria-hidden="true" />}
        <span className={styles.noticeText}>{notice.text}</span>
        {notice.undo && <Button variant="ghost" size="sm" type="button" className={styles.noticeAction} onClick={notice.undo}>Deshacer</Button>}
        <Button variant="ghost" size="sm" type="button" className={styles.noticeClose} aria-label="Cerrar" onClick={onDismiss}><X size={14} strokeWidth={1.75} aria-hidden="true" /></Button>
      </motion.div>}
    </AnimatePresence>
  </div>;
}

/* ------------------------------------------------------------------------------------------------
 * Sidebar: what each client owes, and what came in this month
 * ---------------------------------------------------------------------------------------------- */

type ReceivableRow = { client: InvoiceClient; owed: number; late: number; owedAmount: Amount; lateAmount: Amount; drafts: number };

/** The receivables ledger: outstanding and overdue totals, then each client's balance with its logo. A row filters the list. */
function Receivables({ rows, pending, overdue, view, onView }: { rows: ReceivableRow[]; pending: Amount; overdue: Amount; view: View; onView: (view: View) => void }) {
  return <div className={styles.ledger}>
    <p className={styles.ledgerSummary}>
      <span className={styles.ledgerTotal}>{money(pending.value, pending.code)}</span>
      <span className={styles.muted}>outstanding{overdue.value > 0 && <>, <span className={styles.ledgerLate}>{compactMoney(overdue.value, overdue.code)} overdue</span></>}</span>
    </p>
    <ul className={styles.ledgerList} aria-label="Saldo por cliente">
      {rows.map(({ client, owed, late, owedAmount, lateAmount, drafts }) => {
        const id: View = `client:${client.id}`;
        const on = view === id;
        const label = owed > 0 ? compactMoney(owedAmount.value, owedAmount.code) : drafts > 0 ? `${drafts} ${drafts === 1 ? "draft" : "drafts"}` : "Al día";
        return <li key={client.id}>
          <button type="button" className={styles.ledgerRow} aria-current={on || undefined} data-state={late > 0 ? "late" : owed > 0 ? "owed" : "clear"} onClick={() => onView(on ? "all" : id)}
            aria-label={`${client.name}, ${late > 0 ? `${money(owedAmount.value, owedAmount.code)} outstanding, ${money(lateAmount.value, lateAmount.code)} overdue` : owed > 0 ? `${money(owedAmount.value, owedAmount.code)} outstanding` : drafts > 0 ? `${drafts} ${drafts === 1 ? "draft" : "drafts"}, nothing owed` : "settled"}`}>
            <ClientMark client={client} size={16} />
            <span className={styles.ledgerName}>{client.name}</span>
            <span className={styles.ledgerAmount}>{late > 0 && <CircleAlert size={14} strokeWidth={1.75} aria-hidden="true" />}{label}</span>
          </button>
        </li>;
      })}
    </ul>
  </div>;
}

/** This month's collected money. It counts up when a payment is recorded and opens the paid invoices. */
function Collected({ amount, payments, active, onSelect }: { amount: Amount; payments: number; active: boolean; onSelect: () => void }) {
  return <button type="button" className={styles.collected} aria-current={active || undefined} onClick={onSelect}>
    <span className={styles.collectedHead}>
      <CircleCheck size={16} strokeWidth={1.75} className={styles.collectedIcon} aria-hidden="true" />
      <span>Cobrado este mes</span>
    </span>
    <span className={styles.collectedValue}><AnimatedCounter value={Math.round(amount.value)} prefix={amount.code === "USD" ? "US$" : "RD$"} /></span>
    <span className={styles.collectedDetail}>{payments} {payments === 1 ? "cobro recibido" : "cobros recibidos"}</span>
  </button>;
}

export default InvoiceStudio;

/** Descarga un archivo del mismo origen con su nombre. */
async function downloadFile(href: string, name: string) {
  const res = await fetch(href, { credentials: "same-origin" });
  if (!res.ok) { window.open(href, "_blank", "noopener"); return; }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
