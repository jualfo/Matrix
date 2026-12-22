import { v2Avatar as avatar } from "../../lib/v2-avatars";
import type { ScreenShellLogoVariant } from "../../screen-shell/screen-shell";

/* Sample data for the invoice studio: a New York design studio, seven clients and twelve invoices around
 * Thursday 12 November 2026. Dates are plain ISO days, formatted in UTC so server and client render the same text.
 * People use the seeded spheres from registry/lib/v2-avatars.ts. Client names are fictional. */

export type InvoiceTone = "teal" | "sky" | "orchid" | "violet" | "rose" | "amber" | "green";
export type InvoiceStatus = "draft" | "sent" | "paid";
/** The status a person reads: a sent invoice past its due day is overdue. */
export type InvoiceState = "draft" | "open" | "overdue" | "paid";
export type PaymentMethod = "card" | "applePay" | "googlePay" | "bank";
export type PaidWith = "card" | "bank" | "check";

export interface InvoiceClient {
  id: string;
  name: string;
  contact: string;
  email: string;
  avatar: string;
  address: [string, string];
  tone: InvoiceTone;
  /** One of the screen shell's twelve logo marks ("lens", "bridge", ...). Leave it out to pick one from the name. */
  mark?: ScreenShellLogoVariant;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
}

export interface InvoiceEvent {
  id: string;
  text: string;
  when: string;
  /** A person's avatar; events without one draw a quiet dot. */
  avatar?: string;
}

export interface StudioInvoice {
  id: string;
  number: string;
  clientId: string;
  status: InvoiceStatus;
  /** ISO day, such as "2026-11-12". */
  issued: string;
  /** Days until due; 0 is due on receipt. */
  terms: number;
  /** Percent, such as 8.875. */
  taxRate: number;
  items: InvoiceItem[];
  notes: string;
  methods: Record<PaymentMethod, boolean>;
  reminders: boolean;
  activity: InvoiceEvent[];
  paidOn?: string;
  paidWith?: PaidWith;
  /** Moneda de esta factura; sin ella, la del estudio. */
  currency?: "DOP" | "USD";
  /** RD$ por US$ de esta factura, para sumar facturas de monedas distintas en pesos. */
  rate?: number;
}

export interface InvoiceStudioInfo {
  name: string;
  email: string;
  address: [string, string];
  /** Shown in the paper footer for bank transfers. */
  bank: string;
}

/** Hoy en Santo Domingo (UTC-4), como día ISO. */
export const TODAY = new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
export const NOW_LABEL = "Ahora";

export const studioInfo: InvoiceStudioInfo = {
  name: "Northstar Studio",
  email: "billing@northstar.studio",
  address: ["44 Hudson Street", "New York, NY 10013"],
  bank: "Chase, routing 021000021, account ending 4821",
};

export const viewer = { name: "Emma Collins", email: "emma@northstar.studio", avatar: avatar("emma-collins") };

export const invoiceClients: InvoiceClient[] = [
  { id: "lumen", name: "Lumen Optics", contact: "Olivia Bennett", email: "olivia@lumenoptics.com", avatar: avatar("olivia-bennett"), address: ["220 Kent Avenue", "Brooklyn, NY 11249"], tone: "sky", mark: "lens" },
  { id: "kestrel", name: "Kestrel Analytics", contact: "Daniel Kim", email: "daniel@kestrel.io", avatar: avatar("daniel-kim"), address: ["600 Congress Avenue", "Austin, TX 78701"], tone: "violet", mark: "wedge" },
  { id: "harbor", name: "Harbor & Pine", contact: "Sofia Ramirez", email: "sofia@harborandpine.co", avatar: avatar("sofia-ramirez"), address: ["1 Ferry Building", "San Francisco, CA 94111"], tone: "green", mark: "bridge" },
  { id: "parallax", name: "Parallax Robotics", contact: "Nathan Cole", email: "nathan@parallaxrobotics.ai", avatar: avatar("nathan-cole"), address: ["75 Binney Street", "Cambridge, MA 02142"], tone: "teal", mark: "cube" },
  { id: "cinder", name: "Cinder Labs", contact: "Chloe Nguyen", email: "chloe@cinderlabs.dev", avatar: avatar("chloe-nguyen"), address: ["1201 2nd Avenue", "Seattle, WA 98101"], tone: "rose", mark: "drop" },
  { id: "sable", name: "Sable Audio", contact: "Mateo Alvarez", email: "mateo@sableaudio.com", avatar: avatar("mateo-alvarez"), address: ["2110 Main Street", "Santa Monica, CA 90405"], tone: "amber", mark: "split" },
  { id: "arbor", name: "Arbor Pediatrics", contact: "Hannah Walsh", email: "hannah@arborpeds.com", avatar: avatar("hannah-walsh"), address: ["400 Park Avenue South", "New York, NY 10016"], tone: "orchid", mark: "seed" },
];

const allMethods: Record<PaymentMethod, boolean> = { card: true, applePay: true, googlePay: true, bank: true };
const cardAndBank: Record<PaymentMethod, boolean> = { card: true, applePay: false, googlePay: false, bank: true };
const bankOnly: Record<PaymentMethod, boolean> = { card: false, applePay: false, googlePay: false, bank: true };
const emma = viewer.avatar;
const thanks = "Thank you for working with us. Payment is due by the date above.";

export const studioInvoices: StudioInvoice[] = [
  {
    id: "ns-1049", number: "NS-1049", clientId: "lumen", status: "draft", issued: "2026-11-12", terms: 30, taxRate: 8.875,
    items: [
      { id: "l1", description: "Brand strategy workshop", quantity: 1, rate: 3200 },
      { id: "l2", description: "Identity system", quantity: 1, rate: 6800 },
      { id: "l3", description: "Packaging templates", quantity: 4, rate: 450 },
      { id: "l4", description: "Production support, hours", quantity: 12, rate: 165 },
    ],
    notes: "Brand identity work for October.",
    methods: cardAndBank, reminders: true,
    activity: [{ id: "a1", text: "Emma Collins created this draft", when: "Today, 9:40 AM", avatar: emma }],
  },
  {
    id: "ns-1048", number: "NS-1048", clientId: "cinder", status: "draft", issued: "2026-11-11", terms: 15, taxRate: 0,
    items: [
      { id: "l1", description: "Onboarding flow redesign", quantity: 1, rate: 5400 },
      { id: "l2", description: "Usability sessions", quantity: 6, rate: 280 },
    ],
    notes: thanks,
    methods: allMethods, reminders: true,
    activity: [{ id: "a1", text: "Emma Collins created this draft", when: "Yesterday, 4:12 PM", avatar: emma }],
  },
  {
    id: "ns-1047", number: "NS-1047", clientId: "kestrel", status: "sent", issued: "2026-11-06", terms: 30, taxRate: 0,
    items: [
      { id: "l1", description: "Dashboard design system", quantity: 1, rate: 9600 },
      { id: "l2", description: "Chart component library", quantity: 1, rate: 4200 },
    ],
    notes: thanks,
    methods: allMethods, reminders: true,
    activity: [
      { id: "a3", text: "Daniel Kim viewed the invoice", when: "Nov 7, 10:05 AM", avatar: avatar("daniel-kim") },
      { id: "a2", text: "Sent to daniel@kestrel.io", when: "Nov 6, 3:30 PM", avatar: emma },
      { id: "a1", text: "Emma Collins created this draft", when: "Nov 5, 11:18 AM", avatar: emma },
    ],
  },
  {
    id: "ns-1046", number: "NS-1046", clientId: "harbor", status: "sent", issued: "2026-11-02", terms: 15, taxRate: 0,
    items: [
      { id: "l1", description: "Spring campaign art direction", quantity: 1, rate: 4500 },
      { id: "l2", description: "Photo retouching, images", quantity: 18, rate: 85 },
    ],
    notes: thanks,
    methods: cardAndBank, reminders: true,
    activity: [
      { id: "a2", text: "Sent to sofia@harborandpine.co", when: "Nov 2, 9:12 AM", avatar: emma },
      { id: "a1", text: "Emma Collins created this draft", when: "Oct 30, 5:40 PM", avatar: emma },
    ],
  },
  {
    id: "ns-1045", number: "NS-1045", clientId: "sable", status: "sent", issued: "2026-10-09", terms: 30, taxRate: 0,
    items: [
      { id: "l1", description: "App Store screenshots", quantity: 1, rate: 2400 },
      { id: "l2", description: "Launch film storyboard", quantity: 1, rate: 3600 },
    ],
    notes: thanks,
    methods: cardAndBank, reminders: true,
    activity: [
      { id: "a4", text: "Automatic reminder sent", when: "Nov 9, 9:00 AM" },
      { id: "a3", text: "Mateo Alvarez viewed the invoice", when: "Oct 10, 8:47 AM", avatar: avatar("mateo-alvarez") },
      { id: "a2", text: "Sent to mateo@sableaudio.com", when: "Oct 9, 2:02 PM", avatar: emma },
    ],
  },
  {
    id: "ns-1044", number: "NS-1044", clientId: "parallax", status: "sent", issued: "2026-10-01", terms: 30, taxRate: 0,
    items: [
      { id: "l1", description: "Series B investor deck", quantity: 1, rate: 5200 },
      { id: "l2", description: "Pitch site design and build", quantity: 1, rate: 7400 },
    ],
    notes: thanks,
    methods: bankOnly, reminders: false,
    activity: [
      { id: "a3", text: "Nathan Cole viewed the invoice", when: "Oct 3, 6:31 PM", avatar: avatar("nathan-cole") },
      { id: "a2", text: "Sent to nathan@parallaxrobotics.ai", when: "Oct 1, 10:20 AM", avatar: emma },
    ],
  },
  {
    id: "ns-1043", number: "NS-1043", clientId: "arbor", status: "paid", issued: "2026-10-20", terms: 15, taxRate: 8.875, paidOn: "2026-11-03", paidWith: "card",
    items: [
      { id: "l1", description: "Patient portal wireframes", quantity: 1, rate: 4800 },
      { id: "l2", description: "Accessibility audit", quantity: 1, rate: 2200 },
    ],
    notes: thanks,
    methods: allMethods, reminders: true,
    activity: [
      { id: "a3", text: "Paid by card through Stripe", when: "Nov 3, 1:14 PM", avatar: avatar("hannah-walsh") },
      { id: "a2", text: "Sent to hannah@arborpeds.com", when: "Oct 20, 9:30 AM", avatar: emma },
    ],
  },
  {
    id: "ns-1042", number: "NS-1042", clientId: "lumen", status: "paid", issued: "2026-10-15", terms: 30, taxRate: 8.875, paidOn: "2026-11-10", paidWith: "bank",
    items: [{ id: "l1", description: "Brand audit and positioning", quantity: 1, rate: 3800 }],
    notes: thanks,
    methods: cardAndBank, reminders: true,
    activity: [
      { id: "a3", text: "Bank transfer received", when: "Nov 10, 11:02 AM" },
      { id: "a2", text: "Sent to olivia@lumenoptics.com", when: "Oct 15, 4:45 PM", avatar: emma },
    ],
  },
  {
    id: "ns-1041", number: "NS-1041", clientId: "kestrel", status: "paid", issued: "2026-10-02", terms: 30, taxRate: 0, paidOn: "2026-10-28", paidWith: "card",
    items: [{ id: "l1", description: "Discovery sprint", quantity: 1, rate: 8400 }],
    notes: thanks,
    methods: allMethods, reminders: true,
    activity: [
      { id: "a2", text: "Paid by card through Stripe", when: "Oct 28, 3:16 PM", avatar: avatar("daniel-kim") },
      { id: "a1", text: "Sent to daniel@kestrel.io", when: "Oct 2, 10:00 AM", avatar: emma },
    ],
  },
  {
    id: "ns-1040", number: "NS-1040", clientId: "harbor", status: "paid", issued: "2026-09-28", terms: 30, taxRate: 0, paidOn: "2026-10-21", paidWith: "bank",
    items: [{ id: "l1", description: "Autumn lookbook layout", quantity: 1, rate: 3900 }],
    notes: thanks,
    methods: cardAndBank, reminders: true,
    activity: [
      { id: "a2", text: "Bank transfer received", when: "Oct 21, 9:40 AM" },
      { id: "a1", text: "Sent to sofia@harborandpine.co", when: "Sep 28, 2:10 PM", avatar: emma },
    ],
  },
  {
    id: "ns-1039", number: "NS-1039", clientId: "cinder", status: "paid", issued: "2026-09-15", terms: 30, taxRate: 0, paidOn: "2026-10-09", paidWith: "card",
    items: [{ id: "l1", description: "Design QA retainer, September", quantity: 1, rate: 2500 }],
    notes: thanks,
    methods: allMethods, reminders: true,
    activity: [
      { id: "a2", text: "Paid by card through Stripe", when: "Oct 9, 8:55 AM", avatar: avatar("chloe-nguyen") },
      { id: "a1", text: "Sent to chloe@cinderlabs.dev", when: "Sep 15, 11:30 AM", avatar: emma },
    ],
  },
  {
    id: "ns-1038", number: "NS-1038", clientId: "sable", status: "paid", issued: "2026-09-04", terms: 15, taxRate: 0, paidOn: "2026-09-17", paidWith: "check",
    items: [{ id: "l1", description: "Podcast cover art series", quantity: 6, rate: 350 }],
    notes: thanks,
    methods: bankOnly, reminders: true,
    activity: [
      { id: "a2", text: "Check deposited", when: "Sep 17, 4:20 PM" },
      { id: "a1", text: "Sent to mateo@sableaudio.com", when: "Sep 4, 10:10 AM", avatar: emma },
    ],
  },
];

/* ------------------------------------------------------------------------------------------------
 * Helpers
 * ---------------------------------------------------------------------------------------------- */

const dayMs = 86_400_000;
const toUtc = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const longDay = new Intl.DateTimeFormat("es-DO", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("es-DO", { month: "short", day: "numeric", timeZone: "UTC" });

export const addDays = (iso: string, days: number) => fromUtc(toUtc(iso) + days * dayMs);
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / dayMs);
export const formatDay = (iso: string) => longDay.format(toUtc(iso));
export const formatShortDay = (iso: string) => shortDay.format(toUtc(iso));

/** Moneda del estudio (DOP por defecto); setStudioCurrency la cambia antes de pintar. */
let currencyCode = "DOP";
export const setStudioCurrency = (code: string) => { currencyCode = code; };
export const money = (value: number, code = currencyCode) => new Intl.NumberFormat("es-DO", { style: "currency", currency: code }).format(value);
export const compactMoney = (value: number, code = currencyCode) => { const sym = code === "USD" ? "US$" : "RD$"; return value >= 1000 ? `${sym}${(value / 1000).toFixed(1).replace(/\.0$/, "")}k` : `${sym}${Math.round(value)}`; };
/** Moneda de una factura (la suya, o la del estudio). */
export const curOf = (invoice: Pick<StudioInvoice, "currency">) => invoice.currency ?? (currencyCode as "DOP" | "USD");
/** Un monto con su moneda. */
export type Amount = { value: number; code: string };
/** Suma montos de varias facturas: en su moneda si todas comparten una; si se mezclan, en pesos con la tasa de cada factura. */
export function sumOf(list: StudioInvoice[], pick: (invoice: StudioInvoice) => number): Amount {
  const codes = new Set(list.map(curOf));
  const code = codes.size === 1 ? [...codes][0] : "DOP";
  const value = list.reduce((sum, invoice) => sum + (code === "DOP" && curOf(invoice) === "USD" ? pick(invoice) * (invoice.rate ?? 1) : pick(invoice)), 0);
  return { value: Math.round(value * 100) / 100, code };
}
/** Monto de una factura en pesos, para ordenar y comparar. */
export const inDop = (invoice: StudioInvoice, value: number) => (curOf(invoice) === "USD" ? value * (invoice.rate ?? 1) : value);

export const termLabel = (terms: number) => terms === 0 ? "Al recibir" : `${terms} días`;
export const dueDay = (invoice: StudioInvoice) => addDays(invoice.issued, invoice.terms);

export function stateOf(invoice: StudioInvoice, today = TODAY): InvoiceState {
  if (invoice.status === "draft") return "draft";
  if (invoice.status === "paid") return "paid";
  return daysBetween(today, dueDay(invoice)) < 0 ? "overdue" : "open";
}

export function totalsOf(invoice: Pick<StudioInvoice, "items" | "taxRate">) {
  const subtotal = invoice.items.reduce((sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.rate), 0);
  const tax = Math.round(subtotal * invoice.taxRate) / 100;
  return { subtotal, tax, total: Math.round((subtotal + tax) * 100) / 100 };
}

/** The second line of a list row: when it is due, how late it is or when it was paid. */
export function dueText(invoice: StudioInvoice, today = TODAY) {
  const state = stateOf(invoice, today);
  if (state === "paid") return `Cobrada ${formatShortDay(invoice.paidOn ?? today)}`;
  const days = daysBetween(today, dueDay(invoice));
  if (state === "overdue") return `Vencida hace ${-days} ${-days === 1 ? "día" : "días"}`;
  if (state === "draft") return `Borrador, ${termLabel(invoice.terms).toLowerCase()}`;
  if (days === 0) return "Vence hoy";
  return days === 1 ? "Vence mañana" : `Vence en ${days} días`;
}

export const stateNames: Record<InvoiceState, string> = { draft: "Borrador", open: "Pendiente", overdue: "Vencida", paid: "Cobrada" };
export const stateTones: Record<InvoiceState, InvoiceTone | null> = { draft: null, open: "sky", overdue: "rose", paid: "green" };
export const paidWithNames: Record<PaidWith, string> = { card: "tarjeta", bank: "transferencia", check: "cheque" };
