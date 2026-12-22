import "server-only";
import { env } from "@/lib/env";
import { getBillingSettings } from "@/lib/billing/settings";
import { formatTaxId } from "@/lib/billing/tax-id";

/**
 * Correos de la plataforma con la marca de Julio: cabecera con logo, tarjeta blanca, botón,
 * detalles en tabla y pie con los datos de contacto. HTML de tablas con estilos en línea para que se vea
 * igual en Gmail, Outlook y Apple Mail; siempre va también la versión en texto.
 */

export type EmailBlock =
  | { kind: "p"; text: string }
  | { kind: "details"; rows: [string, string][] }
  | { kind: "button"; label: string; href: string }
  | { kind: "code"; code: string; caption?: string }
  | { kind: "note"; text: string }
  | { kind: "pre"; title?: string; text: string };

export type BrandedEmail = {
  /** Texto que se ve junto al asunto en la bandeja (no se muestra en el correo). */
  preheader: string;
  /** Etiqueta pequeña sobre el título, p. ej. «Contrato» o «Factura». */
  eyebrow?: string;
  title: string;
  blocks: EmailBlock[];
  /** Línea final opcional, encima del pie. */
  signoff?: string;
};

const C = {
  page: "#eef1f2",
  head: "#0f2e2f",
  headText: "#e6f2ef",
  card: "#ffffff",
  ink: "#1b2428",
  soft: "#5d6b70",
  line: "#e3e8ea",
  tint: "#f4f7f7",
  accent: "#0f766e",
  accentText: "#ffffff",
  mint: "#5eead4",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** **negrita** y saltos de línea. */
const rich = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, `<strong style="color:${C.ink};font-weight:600;">$1</strong>`).replace(/\n/g, "<br>");
const plain = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1");

export async function brand() {
  const s = await getBillingSettings();
  const app = env().APP_URL.replace(/\/$/, "");
  const host = new URL(app).host.replace(/^matrix\./, "");
  return {
    name: s.nombreComercial || s.razonSocial || "Matrix",
    legalName: s.razonSocial,
    taxId: s.rnc ? formatTaxId(s.rnc) : "",
    email: s.correo || "",
    phone: s.telefono || "",
    website: `https://${host}`,
    websiteLabel: host,
    logo: `${app}/marca/logo.png`,
  };
}

function blockHtml(b: EmailBlock) {
  switch (b.kind) {
    case "p":
      return `<p style="margin:0 0 16px;font:400 15px/1.6 ${FONT};color:${C.ink};">${rich(b.text)}</p>`;
    case "note":
      return `<p style="margin:0 0 16px;font:400 13px/1.55 ${FONT};color:${C.soft};">${rich(b.text)}</p>`;
    case "button":
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr><td style="border-radius:10px;background:${C.accent};" bgcolor="${C.accent}">
<a href="${esc(b.href)}" target="_blank" style="display:inline-block;padding:14px 28px;font:600 15px/1 ${FONT};color:${C.accentText};text-decoration:none;border-radius:10px;">${esc(b.label)}</a></td></tr></table>`;
    case "code":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr><td align="center" style="background:${C.tint};border:1px solid ${C.line};border-radius:12px;padding:22px 12px;">
<div style="font:700 34px/1 'SF Mono',Menlo,Consolas,monospace;letter-spacing:10px;color:${C.head};">${esc(b.code)}</div>
${b.caption ? `<div style="margin-top:10px;font:400 12px/1.4 ${FONT};color:${C.soft};">${esc(b.caption)}</div>` : ""}</td></tr></table>`;
    case "details":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;border:1px solid ${C.line};border-radius:12px;border-collapse:separate;">
${b.rows
  .map(
    ([k, v], i) =>
      `<tr><td style="padding:11px 16px;${i ? `border-top:1px solid ${C.line};` : ""}font:400 13px/1.4 ${FONT};color:${C.soft};width:42%;vertical-align:top;">${esc(k)}</td><td style="padding:11px 16px;${i ? `border-top:1px solid ${C.line};` : ""}font:600 13px/1.4 ${FONT};color:${C.ink};text-align:right;word-break:break-word;">${rich(v)}</td></tr>`,
  )
  .join("\n")}</table>`;
    case "pre":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;"><tr><td style="background:${C.tint};border-radius:12px;padding:16px 18px;">
${b.title ? `<div style="margin-bottom:6px;font:600 12px/1.4 ${FONT};color:${C.soft};text-transform:uppercase;letter-spacing:.06em;">${esc(b.title)}</div>` : ""}
<div style="font:400 14px/1.6 ${FONT};color:${C.ink};">${rich(b.text)}</div></td></tr></table>`;
  }
}

function blockText(b: EmailBlock) {
  switch (b.kind) {
    case "p":
    case "note":
      return plain(b.text);
    case "button":
      return `${b.label}: ${b.href}`;
    case "code":
      return `${b.code}${b.caption ? `\n${b.caption}` : ""}`;
    case "details":
      return b.rows.map(([k, v]) => `${k}: ${plain(v)}`).join("\n");
    case "pre":
      return `${b.title ? `${b.title}\n` : ""}${plain(b.text)}`;
  }
}

/** Arma el correo con la marca. Devuelve `html` y `text` para pasarlos a sendMail. */
export async function brandedEmail(m: BrandedEmail): Promise<{ html: string; text: string }> {
  const b = await brand();
  const contact = [b.email && `<a href="mailto:${esc(b.email)}" style="color:${C.soft};text-decoration:none;">${esc(b.email)}</a>`, b.phone && esc(b.phone), `<a href="${b.website}" style="color:${C.soft};text-decoration:none;">${esc(b.websiteLabel)}</a>`].filter(Boolean).join(" &nbsp;·&nbsp; ");
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(m.title)}</title></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(m.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="background:${C.head};border-radius:16px 16px 0 0;padding:22px 32px;" bgcolor="${C.head}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;padding-right:12px;"><img src="${b.logo}" width="36" height="36" alt="" style="display:block;border:0;width:36px;height:36px;"></td>
<td style="vertical-align:middle;font:600 16px/1.2 ${FONT};color:${C.headText};">${esc(b.name)}</td>
</tr></table></td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:${C.mint};" bgcolor="${C.mint}">&nbsp;</td></tr>
<tr><td style="background:${C.card};padding:36px 32px 12px;" bgcolor="${C.card}">
${m.eyebrow ? `<div style="margin:0 0 8px;font:600 12px/1.4 ${FONT};color:${C.accent};text-transform:uppercase;letter-spacing:.08em;">${esc(m.eyebrow)}</div>` : ""}
<h1 style="margin:0 0 20px;font:700 22px/1.3 ${FONT};color:${C.ink};">${esc(m.title)}</h1>
${m.blocks.map(blockHtml).join("\n")}
${m.signoff ? `<p style="margin:8px 0 24px;font:400 15px/1.6 ${FONT};color:${C.ink};">${rich(m.signoff)}<br><span style="color:${C.soft};">${esc(b.name)}</span></p>` : ""}
</td></tr>
<tr><td style="background:${C.card};border-top:1px solid ${C.line};border-radius:0 0 16px 16px;padding:20px 32px 26px;" bgcolor="${C.card}">
<div style="font:600 13px/1.5 ${FONT};color:${C.ink};">${esc(b.legalName || b.name)}${b.taxId ? `<span style="font-weight:400;color:${C.soft};"> &nbsp;·&nbsp; RNC/Cédula ${esc(b.taxId)}</span>` : ""}</div>
<div style="margin-top:4px;font:400 12px/1.6 ${FONT};color:${C.soft};">${contact}</div>
</td></tr>
<tr><td align="center" style="padding:16px 12px 0;font:400 11px/1.5 ${FONT};color:#8a979b;">Este correo lo envió ${esc(b.name)} desde su plataforma. Si no lo esperabas, puedes ignorarlo.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.title, "", ...m.blocks.map(blockText).flatMap((t) => [t, ""]), m.signoff ? `${plain(m.signoff)}\n${b.name}` : b.name, "", [b.legalName, b.taxId && `RNC/Cédula ${b.taxId}`, b.email, b.phone, b.websiteLabel].filter(Boolean).join(" · ")].join("\n");
  return { html, text };
}
