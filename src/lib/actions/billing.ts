"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { seal } from "@/lib/vault";
import { sendMail } from "@/lib/mail";
import { computeTotals, formatMoney, round2, validTaxId } from "@/lib/billing/money";
import { certificateInfo, emitEcf, EcfError, refreshEcfStatus, testDgiiAuth } from "@/lib/billing/ecf";
import { getBillingSettings, saveBillingSettings } from "@/lib/billing/settings";
import { invoicePdf } from "@/lib/billing/pdf";
import { invoiceWithLines, nextInvoiceNumber } from "@/lib/billing/queries";
import { ECF_TYPES } from "@/db/schema";
import { todayLocal, addDays } from "@/lib/dates";
import { toActionError, type ActionState } from "./result";
import { invoiceRate } from "@/lib/billing/fx";
import { brandedEmail } from "@/lib/mail/branded";

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

// ─── Clientes ─────────────────────────────────────────────────────
const clientInput = z.object({
  name: z.string().trim().min(2, "Escribe el nombre o razón social").max(150),
  rnc: z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/\D/g, "") || null)
    .refine((v) => !v || validTaxId(v), "RNC o cédula no válido"),
  kind: z.enum(["company", "person", "foreign", "government"]).default("company"),
  email: z.string().trim().email("Correo no válido").optional().or(z.literal("").transform(() => undefined)),
  ccEmails: opt(500),
  phone: opt(40),
  address: opt(255),
  contactName: opt(120),
  currency: z.enum(["DOP", "USD"]).default("DOP"),
  withholds: z.string().optional().transform((v) => v === "on"),
  notes: opt(4000),
});

export async function saveClient(_prev: ActionState, form: FormData): Promise<ActionState> {
  let id = String(form.get("id") ?? "");
  const back = String(form.get("back") ?? "");
  try {
    const { user } = await authorize("billing.manage");
    const input = clientInput.parse(Object.fromEntries(form));
    const data = { ...input, email: input.email ?? null };
    if (id) await db().update(schema.clients).set(data).where(eq(schema.clients.id, id));
    else {
      id = newId();
      await db().insert(schema.clients).values({ id, ...data });
    }
    await recordActivity({ actorId: user.id, verb: "client.saved", entityType: "project", entityId: id, summary: `Guardó el cliente ${input.name}` });
  } catch (err) {
    return toActionError(err);
  }
  revalidatePath("/facturacion", "layout");
  if (back === "stay") return { ok: true };
  redirect(`/facturacion/clientes/${id}`);
}

// ─── Facturas ─────────────────────────────────────────────────────
const lineSchema = z.object({
  description: z.string().trim().min(1, "Cada línea necesita descripción").max(500),
  kind: z.enum(["service", "good"]).default("service"),
  quantity: z.coerce.number().positive("Cantidad mayor que 0"),
  unitPrice: z.coerce.number().min(0),
  discount: z.coerce.number().min(0).default(0),
  itbisRate: z.coerce.number().refine((v) => [0, 16, 18].includes(v)),
});

const invoiceInput = z.object({
  id: z.string().optional(),
  kind: z.enum(["invoice", "quote"]).default("invoice"),
  clientId: z.string().min(1, "Elige un cliente"),
  projectId: z.string().optional().nullable(),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal("").transform(() => null)),
  currency: z.enum(["DOP", "USD"]),
  /** Solo cuenta si exchangeRateManual es true; si no, Matrix pone la tasa del Banco Central del día de la factura. */
  exchangeRate: z.coerce.number().positive().optional(),
  exchangeRateManual: z.boolean().optional(),
  ecfType: z.enum(ECF_TYPES).nullable().optional(),
  notes: z.string().max(4000).optional().nullable(),
  terms: z.string().max(4000).optional().nullable(),
  paymentInfo: z.string().max(4000).optional().nullable(),
  reminders: z.boolean().default(true),
  referenceId: z.string().optional().nullable(),
  modificationCode: z.string().max(1).optional().nullable(),
  modificationReason: z.string().max(90).optional().nullable(),
  lines: z.array(lineSchema).min(1, "Añade al menos una línea").max(200),
});

export type InvoicePayload = z.input<typeof invoiceInput>;

/** Guarda el borrador (Invoice Studio). Devuelve el id. */
/** Tasa a usar: pesos = 1; dólares = la escrita a mano o la venta del Banco Central del día (o del último día hábil). */
async function pickRate(currency: "DOP" | "USD", day: string, manual?: number): Promise<{ rate: number; day: string | null } | { error: string }> {
  if (currency === "DOP") return { rate: 1, day: null };
  if (manual && manual > 0) return { rate: manual, day: null };
  const r = await invoiceRate(day);
  if (!r) return { error: "No tengo la tasa del Banco Central para esa fecha. Escríbela a mano." };
  return { rate: r.sell, day: r.day };
}

/** Tasa del Banco Central para un día (venta, que es la que usa la factura), para el formulario y el MCP. */
export async function fxRateFor(day: string): Promise<{ day: string; buy: number; sell: number } | { error: string }> {
  await authorize("billing.view");
  const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(day);
  return (await invoiceRate(d)) ?? { error: "Sin tasa del Banco Central para esa fecha." };
}

export async function saveInvoice(payload: InvoicePayload): Promise<{ id?: string; error?: string }> {
  try {
    const { user } = await authorize("billing.manage");
    const input = invoiceInput.parse(payload);
    const d = db();
    const s = await getBillingSettings();
    const [client] = await d.select().from(schema.clients).where(eq(schema.clients.id, input.clientId)).limit(1);
    if (!client) return { error: "Cliente no encontrado." };
    const t = computeTotals(input.lines, { withholds: client.withholds && input.kind === "invoice", itbisPct: s.retainItbisPct, isrPct: s.retainIsrPct });
    const fx = await pickRate(input.currency, input.issueDate, input.exchangeRateManual ? input.exchangeRate : undefined);
    if ("error" in fx) return { error: fx.error };
    const values = {
      kind: input.kind,
      clientId: input.clientId,
      projectId: input.projectId || null,
      issueDate: input.issueDate,
      dueDate: input.dueDate || null,
      currency: input.currency,
      exchangeRate: fx.rate,
      exchangeRateDate: fx.day,
      ecfType: input.kind === "quote" ? null : (input.ecfType ?? null),
      notes: input.notes || null,
      terms: input.terms || null,
      paymentInfo: input.paymentInfo || null,
      reminders: input.reminders,
      referenceId: input.referenceId || null,
      modificationCode: input.modificationCode || null,
      modificationReason: input.modificationReason || null,
      subtotal: t.subtotal,
      discountTotal: t.discountTotal,
      itbisTotal: t.itbisTotal,
      itbisWithheld: t.itbisWithheld,
      isrWithheld: t.isrWithheld,
      total: t.total,
    };
    let id = input.id;
    if (id) {
      const [cur] = await d.select().from(schema.invoices).where(eq(schema.invoices.id, id)).limit(1);
      if (!cur) return { error: "No encontrada." };
      if (cur.status !== "draft") return { error: "Solo se pueden editar borradores. Para corregir una factura emitida, crea una nota de crédito." };
      await d.update(schema.invoices).set(values).where(eq(schema.invoices.id, id));
      await d.delete(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, id));
    } else {
      id = newId();
      await d.insert(schema.invoices).values({ id, number: await nextInvoiceNumber(input.kind), createdBy: user.id, ...values });
    }
    await d.insert(schema.invoiceLines).values(input.lines.map((l, i) => ({ id: newId(), invoiceId: id!, position: i, ...l })));
    revalidatePath("/facturacion", "layout");
    return { id };
  } catch (err) {
    const r = toActionError(err);
    return { error: r?.error };
  }
}

/** Emite: con e-CF (firma y envío a la DGII) o como factura interna sin comprobante. */
export async function issueInvoice(id: string): Promise<{ error?: string; status?: string }> {
  const { user } = await authorize("billing.manage");
  const d = db();
  const [inv] = await d.select().from(schema.invoices).where(eq(schema.invoices.id, id)).limit(1);
  if (!inv || inv.kind !== "invoice") return { error: "Factura no encontrada." };
  try {
    // La tasa del Banco Central queda fija al emitir: la del día de la factura (la escrita a mano no se toca).
    if (inv.status === "draft" && inv.currency === "USD" && inv.exchangeRateDate) {
      const fx = await pickRate("USD", inv.issueDate);
      if ("error" in fx) return { error: fx.error };
      await d.update(schema.invoices).set({ exchangeRate: fx.rate, exchangeRateDate: fx.day }).where(eq(schema.invoices.id, id));
    }
    if (inv.ecfType) {
      await authorize("billing.ecf");
      const r = await emitEcf(id);
      await recordActivity({ actorId: user.id, verb: "invoice.ecf", entityType: "project", entityId: id, projectId: inv.projectId, summary: `Emitió e-CF tipo ${inv.ecfType} (factura ${inv.number})` });
      revalidatePath("/facturacion", "layout");
      return { status: r.status };
    }
    await d.update(schema.invoices).set({ status: "issued" }).where(eq(schema.invoices.id, id));
    await recordActivity({ actorId: user.id, verb: "invoice.issued", entityType: "project", entityId: id, projectId: inv.projectId, summary: `Emitió la factura ${inv.number} sin e-CF` });
    revalidatePath("/facturacion", "layout");
    return { status: "issued" };
  } catch (err) {
    revalidatePath(`/facturacion/${id}`);
    if (err instanceof EcfError) return { error: err.message };
    console.error(err);
    return { error: err instanceof Error ? err.message : "Error al emitir" };
  }
}

export async function checkEcf(id: string) {
  await authorize("billing.view");
  try {
    await refreshEcfStatus(id);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Error" };
  }
  revalidatePath(`/facturacion/${id}`);
  return {};
}

export async function deleteDraft(form: FormData) {
  const { user } = await authorize("billing.manage");
  const id = z.string().parse(form.get("id"));
  const [inv] = await db().select().from(schema.invoices).where(eq(schema.invoices.id, id)).limit(1);
  if (!inv || inv.status !== "draft" || inv.encf) return;
  await db().delete(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, id));
  await db().delete(schema.invoices).where(eq(schema.invoices.id, id));
  await recordActivity({ actorId: user.id, verb: "invoice.deleted", entityType: "project", summary: `Borró el borrador ${inv.number}` });
  revalidatePath("/facturacion", "layout");
  redirect("/facturacion");
}

/** Anula una factura sin e-CF. Las e-CF se anulan con una nota de crédito. */
export async function voidInvoice(form: FormData) {
  const { user } = await authorize("billing.manage");
  const id = z.string().parse(form.get("id"));
  const [inv] = await db().select().from(schema.invoices).where(eq(schema.invoices.id, id)).limit(1);
  if (!inv || inv.encf) return;
  await db().update(schema.invoices).set({ status: "void" }).where(eq(schema.invoices.id, id));
  await recordActivity({ actorId: user.id, verb: "invoice.void", entityType: "project", entityId: id, summary: `Anuló la factura ${inv.number}` });
  revalidatePath("/facturacion", "layout");
}

/** Copia una factura/cotización a un borrador nuevo (cotización → factura, duplicar, nota de crédito). */
export async function copyInvoice(form: FormData) {
  const { user } = await authorize("billing.manage");
  const id = z.string().parse(form.get("id"));
  const as = z.enum(["invoice", "quote", "credit"]).parse(form.get("as"));
  const src = await invoiceWithLines(id);
  if (!src) return;
  const s = await getBillingSettings();
  const today = todayLocal();
  const newIdStr = newId();
  const kind = as === "quote" ? "quote" : "invoice";
  const d = db();
  await d.insert(schema.invoices).values({
    id: newIdStr,
    number: await nextInvoiceNumber(kind),
    kind,
    clientId: src.inv.clientId,
    projectId: src.inv.projectId,
    issueDate: today,
    dueDate: as === "credit" ? null : addDays(today, s.dueDays),
    currency: src.inv.currency,
    exchangeRate: src.inv.exchangeRate,
    // Con tasa del Banco Central, la copia la vuelve a tomar al guardarse o emitirse.
    exchangeRateDate: src.inv.exchangeRateDate,
    ecfType: as === "credit" ? "34" : kind === "invoice" ? (src.inv.ecfType && !["33", "34"].includes(src.inv.ecfType) ? src.inv.ecfType : "31") : null,
    referenceId: as === "credit" ? src.inv.id : null,
    modificationCode: as === "credit" ? "1" : null,
    modificationReason: as === "credit" ? "Anulación" : null,
    notes: src.inv.notes,
    terms: src.inv.terms,
    paymentInfo: src.inv.paymentInfo,
    reminders: as !== "credit",
    subtotal: src.inv.subtotal,
    discountTotal: src.inv.discountTotal,
    itbisTotal: src.inv.itbisTotal,
    itbisWithheld: src.inv.itbisWithheld,
    isrWithheld: src.inv.isrWithheld,
    total: src.inv.total,
    createdBy: user.id,
  });
  await d.insert(schema.invoiceLines).values(src.lines.map((l) => ({ ...l, id: newId(), invoiceId: newIdStr })));
  revalidatePath("/facturacion", "layout");
  redirect(`/facturacion/${newIdStr}/editar`);
}

/** Convierte una cotización en un borrador de factura (e-CF 31 por defecto) y devuelve su id. */
export async function convertQuote(id: string): Promise<{ id?: string; error?: string }> {
  const { user } = await authorize("billing.manage");
  const src = await invoiceWithLines(z.string().min(1).parse(id));
  if (!src || src.inv.kind !== "quote") return { error: "Cotización no encontrada." };
  const s = await getBillingSettings();
  const today = todayLocal();
  const newIdStr = newId();
  const d = db();
  const [client] = await d.select().from(schema.clients).where(eq(schema.clients.id, src.inv.clientId)).limit(1);
  // Como factura sí aplican las retenciones del cliente (ISR e ITBIS), que en la cotización no se restaban.
  const t = computeTotals(src.lines, { withholds: !!client?.withholds, itbisPct: s.retainItbisPct, isrPct: s.retainIsrPct });
  // Cotización con tasa del Banco Central: la factura toma la de hoy. Con tasa a mano, se conserva.
  const fx = src.inv.currency === "USD" && src.inv.exchangeRateDate ? await pickRate("USD", today) : { rate: src.inv.exchangeRate, day: src.inv.exchangeRateDate };
  if ("error" in fx) return { error: fx.error };
  await d.insert(schema.invoices).values({
    id: newIdStr,
    number: await nextInvoiceNumber("invoice"),
    kind: "invoice",
    clientId: src.inv.clientId,
    projectId: src.inv.projectId,
    issueDate: today,
    dueDate: addDays(today, s.dueDays),
    currency: src.inv.currency,
    exchangeRate: fx.rate,
    exchangeRateDate: fx.day,
    ecfType: "31",
    notes: src.inv.notes,
    terms: src.inv.terms,
    paymentInfo: src.inv.paymentInfo,
    reminders: true,
    subtotal: t.subtotal,
    discountTotal: t.discountTotal,
    itbisTotal: t.itbisTotal,
    itbisWithheld: t.itbisWithheld,
    isrWithheld: t.isrWithheld,
    total: t.total,
    createdBy: user.id,
  });
  await d.insert(schema.invoiceLines).values(src.lines.map((l) => ({ ...l, id: newId(), invoiceId: newIdStr })));
  await recordActivity({ actorId: user.id, verb: "invoice.from_quote", entityType: "project", entityId: newIdStr, projectId: src.inv.projectId, summary: `Convirtió la cotización ${src.inv.number} en factura` });
  revalidatePath("/facturacion", "layout");
  return { id: newIdStr };
}

// ─── Cobros ───────────────────────────────────────────────────────
export async function addPayment(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const input = z
      .object({
        invoiceId: z.string(),
        amount: z.coerce.number().positive("Monto mayor que 0"),
        paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        method: z.string().max(40).default("transferencia"),
        reference: opt(120),
      })
      .parse(Object.fromEntries(form));
    const d = db();
    const [inv] = await d.select().from(schema.invoices).where(eq(schema.invoices.id, input.invoiceId)).limit(1);
    if (!inv || inv.status === "draft" || inv.status === "void") return { error: "Solo se registran cobros de facturas emitidas." };
    await d.insert(schema.payments).values({ id: newId(), ...input, createdBy: user.id });
    const paid = round2(inv.amountPaid + input.amount);
    const net = round2(inv.total - inv.itbisWithheld - inv.isrWithheld);
    await d
      .update(schema.invoices)
      .set({ amountPaid: paid, status: paid >= net - 0.01 ? "paid" : "issued" })
      .where(eq(schema.invoices.id, inv.id));
    await recordActivity({
      actorId: user.id,
      verb: "invoice.payment",
      entityType: "project",
      entityId: inv.id,
      projectId: inv.projectId,
      summary: `Registró un cobro de ${formatMoney(input.amount, inv.currency)} (factura ${inv.number})`,
    });
    revalidatePath("/facturacion", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deletePayment(form: FormData) {
  await authorize("billing.manage");
  const id = z.string().parse(form.get("id"));
  const d = db();
  const [p] = await d.select().from(schema.payments).where(eq(schema.payments.id, id)).limit(1);
  if (!p) return;
  await d.delete(schema.payments).where(eq(schema.payments.id, id));
  await d
    .update(schema.invoices)
    .set({ amountPaid: sql`GREATEST(0, ${schema.invoices.amountPaid} - ${p.amount})`, status: "issued" })
    .where(and(eq(schema.invoices.id, p.invoiceId)));
  revalidatePath(`/facturacion/${p.invoiceId}`);
}

// ─── Envío por correo ─────────────────────────────────────────────
export async function emailInvoice(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const input = z
      .object({ id: z.string(), to: z.string().min(3), cc: z.string().optional(), subject: z.string().max(300), body: z.string().max(20000), accountId: z.string().optional() })
      .parse(Object.fromEntries(form));
    const data = await invoiceWithLines(input.id);
    if (!data?.client) return { error: "No encontrada." };
    const s = await getBillingSettings();
    const pdf = await invoicePdf(data.inv, data.lines, data.client, s);
    const name = data.inv.encf ?? `${data.inv.kind === "quote" ? "Cotizacion" : "Factura"}-${data.inv.number}`;
    const attachments = [{ filename: `${name}.pdf`, content: pdf, contentType: "application/pdf" }];
    if (data.inv.signedXml) attachments.push({ filename: `${s.rnc}${data.inv.encf}.xml`, content: Buffer.from(data.inv.signedXml), contentType: "application/xml" });
    const inv = data.inv;
    const isQuote = inv.kind === "quote";
    const pending = round2(inv.total - inv.itbisWithheld - inv.isrWithheld - inv.amountPaid);
    const day = (d: string | null) => (d ? new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`)) : "");
    const rows: [string, string][] = [
      [isQuote ? "Cotización" : "Factura", inv.encf ?? `#${inv.number}`],
      ["Fecha", day(inv.issueDate)],
      ...(inv.dueDate && !isQuote ? ([["Vence", day(inv.dueDate)]] as [string, string][]) : []),
      ["Total", `**${formatMoney(inv.total, inv.currency)}**`],
      ...(!isQuote && inv.amountPaid > 0 ? ([["Pendiente", formatMoney(pending, inv.currency)]] as [string, string][]) : []),
    ];
    const mail = await brandedEmail({
      preheader: `${isQuote ? "Cotización" : "Factura"} ${inv.encf ?? `#${inv.number}`} por ${formatMoney(inv.total, inv.currency)}`,
      eyebrow: isQuote ? "Cotización" : "Factura",
      illustration: "factura",
      meta: [isQuote ? "Cotización" : "Factura", inv.encf ?? `#${inv.number}`],
      title: `${isQuote ? "Cotización" : "Factura"} para ${data.client.name}`,
      blocks: [
        { kind: "p", text: input.body.trim() },
        { kind: "details", rows },
        ...(s.paymentInfo && !isQuote ? [{ kind: "pre" as const, title: "Datos de pago", text: s.paymentInfo }] : []),
        { kind: "note", text: `Adjuntamos el PDF${inv.signedXml ? " y el XML del comprobante electrónico" : ""}.` },
      ],
    });
    await sendMail(user.id, { to: input.to, cc: input.cc || undefined, subject: input.subject, ...mail, attachments }, input.accountId || undefined);
    await db().update(schema.invoices).set({ sentAt: new Date() }).where(eq(schema.invoices.id, input.id));
    await recordActivity({ actorId: user.id, verb: "invoice.sent", entityType: "project", entityId: input.id, projectId: data.inv.projectId, summary: `Envió ${name} a ${input.to}` });
    revalidatePath(`/facturacion/${input.id}`);
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && !(err instanceof z.ZodError) && !("digest" in err)) return { error: err.message };
    return toActionError(err);
  }
}

// ─── Ajustes de facturación y e-CF ────────────────────────────────
export async function saveBillingProfile(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.ecf");
    const f = Object.fromEntries(form);
    const rnc = String(f.rnc ?? "").replace(/\D/g, "");
    if (rnc && !validTaxId(rnc)) return { error: "RNC o cédula no válido." };
    const logo = form.get("logo");
    let logoSvg: string | undefined;
    if (logo instanceof File && logo.size) {
      if (logo.size > 200_000) return { error: "El logo SVG es demasiado grande (máx. 200 KB)." };
      logoSvg = await logo.text();
      if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(logoSvg)) return { error: "El logo debe ser un archivo SVG." };
      if (/<script|on\w+\s*=|<foreignObject|xlink:href\s*=\s*"(?!#)|href\s*=\s*"(?!#)/i.test(logoSvg)) return { error: "El SVG trae scripts o enlaces externos; usa uno limpio." };
    }
    await saveBillingSettings({
      ...(logoSvg ? { logoSvg } : {}),
      firmaNombre: String(f.firmaNombre ?? "").trim().slice(0, 40),
      selloCentro: String(f.selloCentro ?? "").trim().slice(0, 28),
      sello: f.sello === "on",
      rnc,
      razonSocial: String(f.razonSocial ?? "").trim(),
      nombreComercial: String(f.nombreComercial ?? "").trim(),
      direccion: String(f.direccion ?? "").trim(),
      municipio: String(f.municipio ?? "").trim(),
      provincia: String(f.provincia ?? "").trim(),
      telefono: String(f.telefono ?? "").trim(),
      correo: String(f.correo ?? "").trim(),
      website: String(f.website ?? "").trim(),
      actividadEconomica: String(f.actividadEconomica ?? "").trim(),
      retainItbisPct: Number(f.retainItbisPct ?? 100),
      retainIsrPct: Number(f.retainIsrPct ?? 10),
      dueDays: Number(f.dueDays ?? 15),
      defaultTerms: String(f.defaultTerms ?? ""),
      paymentInfo: String(f.paymentInfo ?? ""),
      ecfEnvironment: (["TesteCF", "CerteCF", "eCF"].includes(String(f.ecfEnvironment)) ? f.ecfEnvironment : "TesteCF") as "TesteCF",
    });
    await recordActivity({ actorId: user.id, verb: "billing.settings", entityType: "settings", summary: "Actualizó los datos de facturación" });
    revalidatePath("/facturacion", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function uploadCertificate(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.ecf");
    const file = form.get("file");
    const password = String(form.get("password") ?? "");
    if (!(file instanceof File) || !file.size) return { error: "Elige el archivo .p12" };
    if (file.size > 100_000) return { error: "El archivo es demasiado grande para un certificado." };
    const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    let info;
    try {
      info = certificateInfo(b64, password);
    } catch {
      return { error: "No se pudo abrir el certificado. Revisa el archivo y la contraseña." };
    }
    await saveBillingSettings({ certificate: seal(b64), certificatePassword: seal(password), certificateInfo: info });
    await recordActivity({ actorId: user.id, verb: "billing.certificate", entityType: "security", summary: `Subió el certificado digital (${info.subject.slice(0, 80)})` });
    revalidatePath("/facturacion/ecf");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function testDgii(): Promise<{ ok: boolean; message: string }> {
  await authorize("billing.ecf");
  try {
    const r = await testDgiiAuth();
    return { ok: r.ok, message: r.ok ? `Autenticación correcta. Token válido hasta ${r.expires}.` : "La DGII no devolvió token." };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Error" };
  }
}

export async function addSequence(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.ecf");
    const input = z
      .object({
        type: z.enum(ECF_TYPES),
        from: z.coerce.number().int().min(1),
        to: z.coerce.number().int().min(1),
        expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de vencimiento"),
      })
      .refine((v) => v.to >= v.from, "El final debe ser mayor que el inicio")
      .parse(Object.fromEntries(form));
    const d = db();
    await d.update(schema.ecfSequences).set({ active: false }).where(eq(schema.ecfSequences.type, input.type));
    await d.insert(schema.ecfSequences).values({ id: newId(), type: input.type, nextNumber: input.from, endNumber: input.to, expiresAt: input.expiresAt, active: true });
    await recordActivity({ actorId: user.id, verb: "billing.sequence", entityType: "settings", summary: `Registró la secuencia E${input.type} ${input.from}–${input.to}` });
    revalidatePath("/facturacion/ecf");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Vuelve a descargar el padrón de RNC de la DGII en segundo plano. */
export async function refreshDgiiRnc() {
  await authorize("billing.manage");
  const { syncRnc } = await import("@/lib/dgii/rnc");
  void syncRnc(true).catch((e) => console.error("[dgii_rnc]", e));
  revalidatePath("/facturacion/clientes");
}

// ─── Datos internos de una factura ya emitida ────────────────────
/**
 * Lo que no va en el comprobante fiscal se puede cambiar siempre: proyecto, notas, términos,
 * datos de pago y recordatorios. La fecha de pago solo si la factura no es un e-CF
 * (en un e-CF a crédito va dentro del XML firmado como FechaLimitePago).
 */
export async function updateInvoiceDetails(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const input = z
      .object({
        id: z.string().min(1),
        projectId: z.string().optional().transform((v) => v || null),
        notes: z.string().max(4000).optional().transform((v) => v?.trim() || null),
        terms: z.string().max(4000).optional().transform((v) => v?.trim() || null),
        paymentInfo: z.string().max(2000).optional().transform((v) => v?.trim() || null),
        reminders: z.string().optional().transform((v) => v === "on"),
        dueDate: z.string().optional().transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
      })
      .parse(Object.fromEntries(form));
    const d = db();
    const [inv] = await d.select().from(schema.invoices).where(eq(schema.invoices.id, input.id)).limit(1);
    if (!inv) return { error: "La factura ya no existe." };
    if (input.projectId) {
      const [p] = await d.select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.id, input.projectId)).limit(1);
      if (!p) return { error: "Ese proyecto ya no existe." };
    }
    const patch: Partial<typeof schema.invoices.$inferInsert> = {
      projectId: input.projectId,
      notes: input.notes,
      terms: input.terms,
      paymentInfo: input.paymentInfo,
      reminders: input.reminders,
    };
    if (!inv.encf) {
      if (input.dueDate && input.dueDate < inv.issueDate) return { error: "La fecha de pago no puede ser antes de la emisión." };
      patch.dueDate = input.dueDate;
    }
    await d.update(schema.invoices).set(patch).where(eq(schema.invoices.id, inv.id));
    const changed = (Object.keys(patch) as (keyof typeof patch)[]).filter((k) => (patch[k] ?? null) !== ((inv as Record<string, unknown>)[k] ?? null));
    const names: Record<string, string> = { projectId: "proyecto", notes: "notas", terms: "términos", paymentInfo: "datos de pago", reminders: "recordatorios", dueDate: "fecha de pago" };
    await recordActivity({
      actorId: user.id,
      verb: "invoice.updated",
      entityType: "invoice",
      entityId: inv.id,
      projectId: input.projectId ?? inv.projectId,
      summary: `Editó ${inv.encf ?? `la factura ${inv.number}`}${changed.length ? ` (${changed.map((k) => names[k]).join(", ")})` : ""}`,
    });
    revalidatePath(`/facturacion/${inv.id}`);
    revalidatePath("/facturacion");
    if (inv.projectId) revalidatePath("/proyectos", "layout");
    if (input.projectId) revalidatePath("/proyectos", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Igual que deleteDraft pero sin salir de la página (para el estudio de facturas). */
export async function deleteDraftById(id: string): Promise<{ ok: boolean; error?: string }> {
  const { user } = await authorize("billing.manage");
  const [inv] = await db().select().from(schema.invoices).where(eq(schema.invoices.id, z.string().parse(id))).limit(1);
  if (!inv || inv.status !== "draft" || inv.encf) return { ok: false, error: "Solo se pueden borrar borradores sin e-CF." };
  await db().delete(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, inv.id));
  await db().delete(schema.invoices).where(eq(schema.invoices.id, inv.id));
  await recordActivity({ actorId: user.id, verb: "invoice.deleted", entityType: "project", summary: `Borró el borrador ${inv.number}` });
  revalidatePath("/facturacion", "layout");
  return { ok: true };
}
