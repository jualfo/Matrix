import "server-only";
import { and, eq, isNotNull, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { raiseAlert } from "@/lib/alerts";
import { sendMail } from "@/lib/mail";
import { todayLocal } from "@/lib/dates";
import { refreshEcfStatus } from "./ecf";
import { formatMoney, round2 } from "./money";
import { getBillingSettings } from "./settings";
import { brandedEmail } from "@/lib/mail/branded";

/**
 * Tareas de facturación del cron:
 * - cada 5 min: consulta a la DGII los e-CF en proceso;
 * - una vez al día (9:00 RD): avisa de facturas vencidas y envía recordatorios a los clientes.
 */
export async function billingTick(minute: number) {
  const out: Record<string, number> = {};
  if (minute % 5 === 0) {
    const pending = await db()
      .select({ id: schema.invoices.id })
      .from(schema.invoices)
      .where(and(eq(schema.invoices.ecfStatus, "sent"), isNotNull(schema.invoices.trackId)))
      .limit(20);
    for (const p of pending) await refreshEcfStatus(p.id).catch((e) => console.error("[ecf]", e));
    out.ecfChecked = pending.length;
  }
  const now = new Date();
  const hourRD = Number(now.toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Santo_Domingo" }));
  if (hourRD === 9 && minute === 0) out.reminders = await dailyReminders();
  return out;
}

export async function dailyReminders() {
  const s = await getBillingSettings();
  const today = todayLocal();
  const d = db();
  const overdue = await d
    .select({ inv: schema.invoices, client: schema.clients })
    .from(schema.invoices)
    .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
    .where(and(eq(schema.invoices.status, "issued"), eq(schema.invoices.kind, "invoice"), isNotNull(schema.invoices.dueDate), lt(schema.invoices.dueDate, today)));
  const [owner] = await d.select().from(schema.users).where(eq(schema.users.role, "owner")).limit(1);
  let sent = 0;
  for (const { inv, client } of overdue) {
    const days = Math.round((new Date(today).getTime() - new Date(inv.dueDate!).getTime()) / 86400000);
    const pending = round2(inv.total - inv.itbisWithheld - inv.isrWithheld - inv.amountPaid);
    const label = inv.encf ?? `factura ${inv.number}`;
    await raiseAlert({
      severity: days > 30 ? "critical" : "warning",
      title: `${client.name}: ${label} vencida hace ${days} días`,
      body: `Pendiente ${formatMoney(pending, inv.currency)}`,
      href: `/facturacion/${inv.id}`,
      dedupeKey: `overdue:${inv.id}:${today}`,
      event: "invoice.overdue",
    });
    if (inv.reminders && client.email && owner && s.reminderDays.includes(days)) {
      await sendMail(owner.id, {
        to: client.email,
        cc: client.ccEmails ?? undefined,
        subject: `Recordatorio de pago: ${label}`,
        ...(await brandedEmail({
          preheader: `${label} por ${formatMoney(pending, inv.currency)} venció hace ${days} días.`,
          eyebrow: "Recordatorio de pago",
          illustration: "factura",
          meta: ["Vencida hace", `${days} días`],
          title: `${label[0].toUpperCase()}${label.slice(1)} pendiente`,
          blocks: [
            { kind: "p", text: `Hola${client.contactName ? ` ${client.contactName}` : ""}, le recordamos que la **${label}** está pendiente de pago.` },
            { kind: "details", rows: [["Monto pendiente", `**${formatMoney(pending, inv.currency)}**`], ["Venció el", new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${inv.dueDate}T12:00:00Z`))], ["Días de atraso", String(days)]] },
            ...(s.paymentInfo ? [{ kind: "pre" as const, title: "Datos de pago", text: s.paymentInfo }] : []),
            { kind: "note", text: "Si ya realizó el pago, por favor ignore este mensaje." },
          ],
          signoff: "Gracias,",
        })),
      })
        .then(async () => {
          sent++;
          await d.update(schema.invoices).set({ lastReminderAt: new Date() }).where(eq(schema.invoices.id, inv.id));
        })
        .catch((e) => console.error("[recordatorio]", e));
    }
  }
  return sent;
}
