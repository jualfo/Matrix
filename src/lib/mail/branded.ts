import "server-only";
import { env } from "@/lib/env";
import { getBillingSettings } from "@/lib/billing/settings";
import { formatTaxId } from "@/lib/billing/tax-id";
import type { Illustration } from "./art";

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
  /** Ilustración de la portada. */
  illustration?: Illustration;
  /** Dato corto arriba a la derecha de la cabecera (número de documento, fecha…). */
  meta?: [string, string];
  /** Los primeros párrafos y el primer botón van en la portada; el resto, en la sección blanca. */
  blocks: EmailBlock[];
  /** Lista con marcas de «listo» en una sección aparte, p. ej. «Qué sigue». */
  steps?: { title: string; items: string[] };
  /** Línea final opcional, encima del pie. */
  signoff?: string;
};

const C = {
  page: "#dde4e6",
  head: "#163031",
  headText: "#e6f2ef",
  card: "#ffffff",
  ink: "#1b2428",
  soft: "#5d6b70",
  line: "#e3e8ea",
  tint: "#f4f7f7",
  accent: "#0f766e",
  accentText: "#ffffff",
  mint: "#6bfdd9",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** **negrita** y saltos de línea. */
const rich = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, `<strong style="color:${C.ink};font-weight:600;">$1</strong>`).replace(/\n/g, "<br>");
const plain = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1");

/** Datos de contacto fijos de la marca (web, teléfono y WhatsApp al mismo número). */
export const BRAND_CONTACT = { website: "https://juliojimenezdev.com", websiteLabel: "juliojimenezdev.com", phone: "829-452-3486" };

export async function brand() {
  const s = await getBillingSettings();
  const app = env().APP_URL.replace(/\/$/, "");
  return {
    name: s.nombreComercial || s.razonSocial || "Matrix",
    legalName: s.razonSocial,
    taxId: s.rnc ? formatTaxId(s.rnc) : "",
    email: s.correo || "",
    phone: BRAND_CONTACT.phone,
    website: BRAND_CONTACT.website,
    websiteLabel: BRAND_CONTACT.websiteLabel,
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
  const app = env().APP_URL.replace(/\/$/, "");
  const HERO = "eef2f2";
  const WHITE = "ffffff";
  const DARK = C.head.slice(1);
  const cut = (top: string, bottom: string, rise: "l" | "r") =>
    `<tr><td style="font-size:0;line-height:0;background:#${bottom};" bgcolor="#${bottom}"><img src="${app}/marca/corte/${top}-${bottom}-${rise}.png" width="600" height="40" alt="" style="display:block;width:100%;height:auto;border:0;"></td></tr>`;
  // Portada: los primeros párrafos y el primer botón.
  const firstButton = m.blocks.findIndex((x) => x.kind === "button");
  let heroEnd = 0;
  while (heroEnd < m.blocks.length && m.blocks[heroEnd].kind === "p" && heroEnd < 3) heroEnd++;
  if (firstButton === heroEnd) heroEnd++;
  const hero = m.blocks.slice(0, heroEnd);
  const rest = m.blocks.slice(heroEnd);
  const heroHtml = hero
    .map((x) =>
      x.kind === "button"
        ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:6px auto 4px;"><tr><td style="border-radius:999px;background:${C.accent};" bgcolor="${C.accent}"><a href="${esc(x.href)}" target="_blank" style="display:inline-block;padding:15px 34px;font:600 15px/1 ${FONT};color:${C.accentText};text-decoration:none;border-radius:999px;">${esc(x.label)} &rarr;</a></td></tr></table>`
        : x.kind === "p"
          ? `<p style="margin:0 0 14px;font:400 15px/1.65 ${FONT};color:${C.ink};text-align:center;">${rich(x.text)}</p>`
          : "",
    )
    .join("\n");
  const wa = b.phone.replace(/\D/g, "").replace(/^(\d{10})$/, "1$1");
  const channel = (icon: string, label: string, href: string) =>
    `<td align="center" valign="top" style="padding:0 10px;"><a href="${esc(href)}" target="_blank" style="text-decoration:none;"><img src="${app}/marca/icono/${icon}.png" width="28" height="28" alt="" style="display:block;margin:0 auto 6px;border:0;"><span style="font:500 12px/1.3 ${FONT};color:${C.headText};">${esc(label)}</span></a></td>`;

  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(m.title)}</title>
<style>@media (max-width:620px){.px{padding-left:22px!important;padding-right:22px!important}.h1{font-size:22px!important}.stack td{display:block!important;width:100%!important;text-align:left!important}}</style></head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(m.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};"><tr><td align="center" style="padding:24px 10px 32px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 6px 10px;font:400 11px/1.4 ${FONT};color:#7c8b90;">${esc(m.preheader)}</td></tr>

<tr><td class="px" style="background:${C.head};border-radius:18px 18px 0 0;padding:26px 36px 20px;" bgcolor="${C.head}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;padding-right:12px;"><img src="${b.logo}" width="40" height="40" alt="" style="display:block;border:0;width:40px;height:40px;"></td>
<td style="vertical-align:middle;font:700 16px/1.2 ${FONT};color:#ffffff;">${esc(b.name)}<div style="font:400 11px/1.4 ${FONT};color:${C.mint};letter-spacing:.06em;text-transform:uppercase;margin-top:2px;">${esc(m.eyebrow ?? "Notificación")}</div></td>
</tr></table></td>
${m.meta ? `<td align="right" style="vertical-align:middle;font:400 12px/1.5 ${FONT};color:${C.headText};">${esc(m.meta[0])}<br><span style="font-weight:600;color:#ffffff;">${esc(m.meta[1])}</span></td>` : ""}
</tr></table></td></tr>
${cut(DARK, HERO, "l")}

<tr><td class="px" align="center" style="background:#${HERO};padding:10px 40px 8px;" bgcolor="#${HERO}">
<h1 class="h1" style="margin:0 0 6px;font:700 26px/1.3 ${FONT};color:${C.ink};text-align:center;">${esc(m.title)}</h1>
${m.illustration ? `<img src="${app}/marca/ilustracion/${m.illustration}.png" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;margin:4px auto 10px;border:0;">` : `<div style="height:14px;"></div>`}
${heroHtml}
</td></tr>
${cut(HERO, WHITE, "r")}

${
  rest.length || m.signoff
    ? `<tr><td class="px" style="background:#ffffff;padding:18px 40px 14px;" bgcolor="#ffffff">
${rest.map(blockHtml).join("\n")}
${m.signoff ? `<p style="margin:6px 0 18px;font:400 15px/1.6 ${FONT};color:${C.ink};">${rich(m.signoff)}<br><span style="font-weight:600;">${esc(b.name)}</span></p>` : ""}
</td></tr>`
    : ""
}
${
  m.steps
    ? `${cut(WHITE, HERO, "l")}
<tr><td class="px" style="background:#${HERO};padding:6px 40px 22px;" bgcolor="#${HERO}">
<h2 style="margin:0 0 14px;font:700 18px/1.3 ${FONT};color:${C.ink};text-align:center;">${esc(m.steps.title)}</h2>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
${m.steps.items.map((it, n) => `<tr><td valign="top" style="padding:0 12px 12px 0;"><div style="width:26px;height:26px;border-radius:999px;background:${C.accent};color:#ffffff;font:700 13px/26px ${FONT};text-align:center;">${n + 1}</div></td><td valign="top" style="padding:3px 0 12px;font:400 14px/1.55 ${FONT};color:${C.ink};">${rich(it)}</td></tr>`).join("\n")}
</table></td></tr>
${cut(HERO, DARK, "r")}`
    : cut(WHITE, DARK, "r")
}

<tr><td class="px" align="center" style="background:${C.head};padding:12px 36px 26px;border-radius:0 0 18px 18px;" bgcolor="${C.head}">
<div style="font:700 17px/1.3 ${FONT};color:#ffffff;margin-bottom:4px;">¿Tienes alguna pregunta?</div>
<div style="font:400 13px/1.5 ${FONT};color:${C.headText};margin-bottom:16px;">Escríbenos por el medio que prefieras.</div>
<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr>
${b.email ? channel("correo", "Correo", `mailto:${b.email}`) : ""}
${wa ? channel("whatsapp", "WhatsApp", `https://wa.me/${wa}`) : ""}
${channel("web", b.websiteLabel, b.website)}
</tr></table></td></tr>

<tr><td align="center" style="padding:22px 20px 0;">
<img src="${b.logo}?v=dark" width="30" height="30" alt="" style="display:block;margin:0 auto 8px;border:0;">
<div style="font:600 12px/1.5 ${FONT};color:${C.ink};">${esc(b.legalName || b.name)}${b.taxId ? ` &nbsp;·&nbsp; <span style="font-weight:400;color:${C.soft};">RNC/Cédula ${esc(b.taxId)}</span>` : ""}</div>
<div style="font:400 11px/1.6 ${FONT};color:#7c8b90;">${[b.email, b.phone, b.websiteLabel].filter(Boolean).map(esc).join(" &nbsp;·&nbsp; ")}</div>
<div style="margin-top:10px;font:400 11px/1.5 ${FONT};color:#93a1a5;">Recibes este correo por una gestión con ${esc(b.name)}. Si no lo esperabas, puedes ignorarlo.</div>
</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.title, "", ...m.blocks.map(blockText).flatMap((t) => [t, ""]), ...(m.steps ? [m.steps.title, ...m.steps.items.map((it, n) => `${n + 1}. ${plain(it)}`), ""] : []), m.signoff ? `${plain(m.signoff)}\n${b.name}` : b.name, "", [b.legalName, b.taxId && `RNC/Cédula ${b.taxId}`, b.email, b.phone, b.websiteLabel].filter(Boolean).join(" · ")].join("\n");
  return { html, text };
}
