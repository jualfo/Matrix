import "server-only";
import { env } from "@/lib/env";
import { getBillingSettings } from "@/lib/billing/settings";
import { formatMoney } from "@/lib/billing/money";
import { brandedEmail } from "./branded";

/**
 * Un ejemplo de cada correo automático de Matrix, con datos ficticios, para revisar el diseño.
 * Mismos textos que los correos reales (legal, facturación, citas, equipo, alertas).
 */
export async function demoEmails(to: string) {
  const app = env().APP_URL.replace(/\/$/, "");
  const s = await getBillingSettings();
  const who = s.nombreComercial || s.razonSocial || "Matrix";
  const long = (d: Date, time = false) => new Intl.DateTimeFormat("es-DO", { dateStyle: "long", ...(time ? { timeStyle: "short" } : {}), timeZone: "America/Santo_Domingo" }).format(d);
  const now = new Date();
  const inDays = (n: number) => new Date(now.getTime() + n * 86_400_000);
  const doc = { title: "Contrato de servicios de desarrollo web", number: "LEG-0099" };
  const hash = "3f1c9a0d2b7e4c58a6f90e1d2c3b4a5968778695a4b3c2d1e0f9a8b7c6d5e4f3";
  const pay = s.paymentInfo ? [{ kind: "pre" as const, title: "Datos de pago", text: s.paymentInfo }] : [];

  const list: { subject: string; mail: Promise<{ html: string; text: string }> }[] = [
    {
      subject: `Contrato para revisar y aceptar: ${doc.title} (${doc.number})`,
      mail: brandedEmail({
        preheader: `${who} te envió «${doc.title}» para revisarlo y aceptarlo.`,
        eyebrow: "Contrato para aceptar",
        illustration: "contrato",
        meta: ["Documento", doc.number],
        steps: { title: "Cómo aceptarlo", items: ["Abre el contrato con el botón y léelo con calma.", `Pulsa **«Enviarme el código»**: te llegará un código de 6 dígitos a ${to}.`, "Escribe el código y tu nombre, marca la casilla y pulsa **«Acepto el contrato»**.", "Recibirás tu copia en PDF con la constancia de aceptación."] },
        title: doc.title,
        blocks: [
          { kind: "p", text: "Hola Cliente," },
          { kind: "p", text: `Te enviamos el contrato **${doc.title}** para que lo revises y, si estás de acuerdo, lo aceptes en línea. No necesitas imprimir ni firmar a mano.` },
          { kind: "button", label: "Revisar y aceptar el contrato", href: `${app}/legal` },
          { kind: "details", rows: [["Documento", doc.number], ["Enviado a", to], ["Disponible hasta", long(inDays(7))]] },
          { kind: "note", text: `Al aceptar te pediremos un código de 6 dígitos que llegará a este mismo correo. Huella SHA-256 del documento: ${hash}` },
        ],
        signoff: "Quedamos atentos a cualquier pregunta.",
      }),
    },
    {
      subject: `Tu código para aceptar el contrato: 482913`,
      mail: brandedEmail({
        preheader: "Tu código es 482913. Vence en 10 minutos.",
        eyebrow: "Código de verificación",
        illustration: "codigo",
        meta: ["Documento", doc.number],
        title: "Confirma que eres tú",
        blocks: [
          { kind: "p", text: `Usa este código para aceptar el contrato **${doc.title}** (${doc.number}):` },
          { kind: "code", code: "482913", caption: "Vence en 10 minutos · solo sirve una vez" },
          { kind: "note", text: `Si no pediste este código, ignora este correo: nadie puede aceptar el contrato sin él. ${who} nunca te pedirá este código por teléfono.` },
        ],
      }),
    },
    {
      subject: `Contrato aceptado: ${doc.title} (${doc.number})`,
      mail: brandedEmail({
        preheader: `Tu copia de «${doc.title}» con la constancia de aceptación.`,
        eyebrow: "Contrato aceptado",
        illustration: "aceptado",
        meta: ["Documento", doc.number],
        steps: { title: "Qué sigue", items: ["Guarda el PDF adjunto: es tu copia del contrato con la constancia de aceptación.", "Escanea el código QR de la última página para verificar el contrato en línea cuando lo necesites.", "Te contactaremos para coordinar los próximos pasos."] },
        title: "¡Gracias! El contrato quedó aceptado",
        blocks: [
          { kind: "p", text: `Hola Cliente, adjuntamos tu copia de **${doc.title}** con la constancia de aceptación al final. Guárdala para tus registros.` },
          { kind: "details", rows: [["Documento", doc.number], ["Aceptado por", "Cliente Demo"], ["Fecha", long(now, true)], ["Firma del proveedor", "Firma digital con certificado"]] },
          { kind: "note", text: `Huella SHA-256 del contrato aceptado: ${hash}` },
        ],
        signoff: "Es un gusto trabajar contigo.",
      }),
    },
    {
      subject: "Factura #0099 de " + who,
      mail: brandedEmail({
        preheader: `Factura #0099 por ${formatMoney(45000)}`,
        eyebrow: "Factura",
        illustration: "factura",
        meta: ["Factura", "#0099"],
        title: "Factura para Cliente Demo",
        blocks: [
          { kind: "p", text: "Hola, adjuntamos la factura del desarrollo y soporte web de este mes. Cualquier duda, con gusto." },
          { kind: "details", rows: [["Factura", "#0099"], ["Fecha", long(now)], ["Vence", long(inDays(15))], ["Total", `**${formatMoney(45000)}**`]] },
          ...pay,
          { kind: "note", text: "Adjuntamos el PDF." },
        ],
      }),
    },
    {
      subject: "Cotización #0100 de " + who,
      mail: brandedEmail({
        preheader: `Cotización #0100 por ${formatMoney(850, "USD")}`,
        eyebrow: "Cotización",
        illustration: "factura",
        meta: ["Cotización", "#0100"],
        title: "Cotización para Cliente Demo",
        blocks: [
          { kind: "p", text: "Hola, te comparto la cotización de la tienda en línea que conversamos." },
          { kind: "details", rows: [["Cotización", "#0100"], ["Fecha", long(now)], ["Total", `**${formatMoney(850, "USD")}**`]] },
          { kind: "note", text: "Adjuntamos el PDF." },
        ],
      }),
    },
    {
      subject: "Recordatorio de pago: factura #0098",
      mail: brandedEmail({
        preheader: `Factura #0098 por ${formatMoney(12500)} venció hace 7 días.`,
        eyebrow: "Recordatorio de pago",
        illustration: "factura",
        meta: ["Vencida hace", "7 días"],
        title: "Factura #0098 pendiente",
        blocks: [
          { kind: "p", text: "Hola Cliente, le recordamos que la **factura #0098** está pendiente de pago." },
          { kind: "details", rows: [["Monto pendiente", `**${formatMoney(12500)}**`], ["Venció el", long(inDays(-7))], ["Días de atraso", "7"]] },
          ...pay,
          { kind: "note", text: "Si ya realizó el pago, por favor ignore este mensaje." },
        ],
        signoff: "Gracias,",
      }),
    },
    {
      subject: "Cita confirmada: Reunión de proyecto",
      mail: brandedEmail({
        preheader: `Reunión de proyecto · ${long(inDays(2), true)}`,
        eyebrow: "Cita confirmada",
        illustration: "cita",
        meta: ["Duración", "30 min"],
        title: "Reunión de proyecto",
        blocks: [
          { kind: "p", text: "Hola Cliente, tu cita quedó confirmada. Te esperamos." },
          { kind: "details", rows: [["Fecha y hora", `${long(inDays(2), true)} (hora de Santo Domingo)`], ["Duración", "30 minutos"], ["Lugar", "Google Meet"]] },
          { kind: "note", text: "¿No puedes asistir? Cancélala para liberar el espacio:" },
          { kind: "button", label: "Cancelar la cita", href: app },
        ],
        signoff: "Gracias por reservar.",
      }),
    },
    {
      subject: "Cita cancelada: Reunión de proyecto",
      mail: brandedEmail({
        preheader: `Tu cita del ${long(inDays(2), true)} fue cancelada.`,
        eyebrow: "Cita cancelada",
        illustration: "cita",
        title: "Reunión de proyecto",
        blocks: [
          { kind: "p", text: `Hola Cliente, tu cita del **${long(inDays(2), true)}** fue cancelada. Disculpa las molestias.` },
          { kind: "button", label: "Reservar otra fecha", href: app },
        ],
      }),
    },
    {
      subject: `${who} te invitó a Matrix`,
      mail: brandedEmail({
        preheader: `${who} te dio acceso a Matrix.`,
        eyebrow: "Invitación",
        illustration: "equipo",
        title: `${who} te invitó a Matrix`,
        blocks: [
          { kind: "p", text: `Hola, **${who}** te dio acceso a Matrix. Entra con la cuenta de Google o GitHub de este correo (**${to}**).` },
          { kind: "button", label: "Entrar a Matrix", href: `${app}/login` },
          { kind: "note", text: "La primera vez tendrás que activar la verificación en dos pasos." },
        ],
      }),
    },
    {
      subject: "⚠️ Matrix: El servidor Tyson usa el 91 % del disco",
      mail: brandedEmail({
        preheader: "Quedan 7 GB libres en el disco principal.",
        eyebrow: "Aviso",
        illustration: "aviso",
        title: "El servidor Tyson usa el 91 % del disco",
        blocks: [
          { kind: "p", text: "Quedan 7 GB libres en el disco principal. Revisa los respaldos y registros antiguos." },
          { kind: "button", label: "Abrir en Matrix", href: app },
        ],
      }),
    },
  ];
  return Promise.all(list.map(async (x, i) => ({ subject: `[Demo ${i + 1}/${list.length}] ${x.subject}`, ...(await x.mail) })));
}
