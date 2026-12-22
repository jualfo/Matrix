/**
 * Ilustraciones de línea para la cabecera de los correos (estilo plano: trazo petróleo, rellenos menta,
 * nubes y puntos de adorno), cortes diagonales entre secciones e iconos del pie. Se sirven como PNG
 * desde /marca/… porque los clientes de correo no muestran SVG.
 */

const INK = "#163031";
const MINT = "#6bfdd9";
const MINT_SOFT = "#ccfbf1";
const LINE = "#9fb3b3";

export const ART_W = 560;
export const ART_H = 210;

const S = `stroke="${INK}" stroke-linecap="round" stroke-linejoin="round"`;
const thin = `fill="none" stroke="${LINE}" stroke-width="2" stroke-linecap="round"`;

/** Fondo común: horizonte, nubes y puntos, como en la referencia. */
const scene = `
<line x1="20" y1="178" x2="150" y2="178" ${thin}/><line x1="170" y1="178" x2="190" y2="178" ${thin}/><line x1="390" y1="178" x2="540" y2="178" ${thin}/>
<path d="M60 92 q0-14 14-14 q4-12 18-10 q12 0 14 12 q12 2 12 12 z" ${thin}/>
<path d="M452 62 q0-12 12-12 q4-10 16-8 q10 0 12 10 q10 2 10 10 z" ${thin}/>
<circle cx="132" cy="44" r="5" ${thin}/><circle cx="430" cy="150" r="4" ${thin}/><circle cx="520" cy="112" r="5" ${thin}/><circle cx="40" cy="140" r="3.5" ${thin}/>
<path d="M486 128 l8 8 m0 -8 l-8 8" ${thin}/><path d="M96 150 l7 7 m0 -7 l-7 7" ${thin}/>`;

const ART: Record<string, string> = {
  // Documento con líneas, sello y pluma.
  contrato: `
<rect x="214" y="30" width="118" height="148" rx="8" fill="#ffffff" ${S}/>
<rect x="232" y="50" width="62" height="10" rx="3" fill="${MINT}" stroke="none"/>
<line x1="232" y1="78" x2="314" y2="78" ${S} stroke-width="2.5"/><line x1="232" y1="94" x2="314" y2="94" ${S} stroke-width="2.5"/>
<line x1="232" y1="110" x2="298" y2="110" ${S} stroke-width="2.5"/><line x1="232" y1="126" x2="306" y2="126" ${S} stroke-width="2.5"/>
<path d="M232 154 q12 -14 22 0 t22 0" ${S} stroke-width="2.5"/>
<circle cx="318" cy="158" r="20" fill="${MINT_SOFT}" ${S}/><path d="M309 158 l6 6 l12 -13" ${S}/>
<path d="M352 150 l52 -86 l14 8 l-52 86 l-16 8 z" fill="${MINT}" ${S}/><line x1="400" y1="70" x2="414" y2="78" ${S}/>`,
  // Teléfono con candado.
  codigo: `
<rect x="226" y="26" width="96" height="152" rx="14" fill="#ffffff" ${S}/>
<line x1="258" y1="40" x2="290" y2="40" ${S}/>
<rect x="242" y="56" width="64" height="96" rx="6" fill="${MINT_SOFT}" stroke="none"/>
<rect x="256" y="98" width="36" height="30" rx="5" fill="${MINT}" ${S}/>
<path d="M262 98 v-10 a12 12 0 0 1 24 0 v10" ${S}/><circle cx="274" cy="112" r="3.5" fill="${INK}"/>
<circle cx="274" cy="164" r="5" ${S} stroke-width="2.5"/>
<rect x="346" y="88" width="84" height="40" rx="10" fill="#ffffff" ${S}/>
<circle cx="364" cy="108" r="4" fill="${INK}"/><circle cx="381" cy="108" r="4" fill="${INK}"/><circle cx="398" cy="108" r="4" fill="${INK}"/><circle cx="415" cy="108" r="4" fill="${INK}"/>`,
  // Documento aceptado con escudo.
  aceptado: `
<rect x="196" y="34" width="112" height="144" rx="8" fill="#ffffff" ${S}/>
<line x1="214" y1="60" x2="290" y2="60" ${S} stroke-width="2.5"/><line x1="214" y1="78" x2="290" y2="78" ${S} stroke-width="2.5"/>
<line x1="214" y1="96" x2="272" y2="96" ${S} stroke-width="2.5"/><line x1="214" y1="114" x2="284" y2="114" ${S} stroke-width="2.5"/>
<path d="M322 64 l44 -16 l44 16 v40 c0 30 -22 48 -44 58 c-22 -10 -44 -28 -44 -58 z" fill="${MINT}" ${S}/>
<path d="M346 104 l14 14 l26 -28" ${S} stroke-width="4"/>`,
  // Calendario con marca.
  cita: `
<rect x="206" y="42" width="148" height="136" rx="10" fill="#ffffff" ${S}/>
<path d="M206 76 h148" ${S}/><rect x="208" y="44" width="144" height="30" rx="8" fill="${MINT}" stroke="none"/>
<line x1="238" y1="30" x2="238" y2="56" ${S}/><line x1="322" y1="30" x2="322" y2="56" ${S}/>
${[0, 1, 2, 3].map((c) => [0, 1, 2].map((r) => `<rect x="${222 + c * 32}" y="${92 + r * 26}" width="18" height="14" rx="3" fill="${c === 2 && r === 1 ? INK : MINT_SOFT}" stroke="none"/>`).join("")).join("")}
<circle cx="386" cy="146" r="26" fill="#ffffff" ${S}/><path d="M386 132 v14 l10 8" ${S}/>`,
  // Factura con monto.
  factura: `
<path d="M216 30 h112 v148 l-14 -10 l-14 10 l-14 -10 l-14 10 l-14 -10 l-14 10 l-14 -10 l-14 10 z" fill="#ffffff" ${S}/>
<rect x="234" y="48" width="48" height="10" rx="3" fill="${MINT}" stroke="none"/>
<line x1="234" y1="78" x2="310" y2="78" ${S} stroke-width="2.5"/><line x1="234" y1="94" x2="300" y2="94" ${S} stroke-width="2.5"/>
<line x1="234" y1="110" x2="310" y2="110" ${S} stroke-width="2.5"/>
<line x1="262" y1="136" x2="310" y2="136" ${S} stroke-width="4"/>
<circle cx="380" cy="112" r="34" fill="${MINT}" ${S}/>
<path d="M392 98 c-4 -6 -24 -6 -24 4 c0 12 26 6 26 18 c0 10 -20 10 -26 4 M380 88 v6 M380 130 v6" ${S}/>`,
  // Dos personas.
  equipo: `
<circle cx="242" cy="78" r="26" fill="${MINT_SOFT}" ${S}/><path d="M196 172 c0 -36 20 -56 46 -56 s46 20 46 56" fill="${MINT_SOFT}" ${S}/>
<circle cx="320" cy="70" r="30" fill="${MINT}" ${S}/><path d="M266 172 c0 -42 24 -64 54 -64 s54 22 54 64" fill="${MINT}" ${S}/>
<circle cx="398" cy="58" r="16" fill="#ffffff" ${S}/><path d="M398 50 v16 M390 58 h16" ${S}/>`,
  // Carpeta con documentos y flecha de subida.
  documentos: `
<rect x="226" y="40" width="92" height="110" rx="6" fill="#ffffff" ${S} transform="rotate(-8 272 95)"/>
<rect x="244" y="34" width="92" height="110" rx="6" fill="#ffffff" ${S}/>
<rect x="260" y="52" width="40" height="9" rx="3" fill="${MINT}" stroke="none"/>
<line x1="260" y1="76" x2="320" y2="76" ${S} stroke-width="2.5"/><line x1="260" y1="92" x2="310" y2="92" ${S} stroke-width="2.5"/>
<path d="M200 96 h58 l12 14 h88 a8 8 0 0 1 8 8 v52 a8 8 0 0 1 -8 8 h-150 a8 8 0 0 1 -8 -8 z" fill="${MINT}" ${S}/>
<circle cx="400" cy="92" r="28" fill="#ffffff" ${S}/><path d="M400 106 v-28 M388 90 l12 -12 l12 12" ${S} stroke-width="3.5"/>`,
  // Campana.
  aviso: `
<path d="M234 150 c10 -12 12 -28 12 -50 c0 -26 16 -46 34 -50 c18 4 34 24 34 50 c0 22 2 38 12 50 z" fill="${MINT}" ${S}/>
<line x1="222" y1="150" x2="338" y2="150" ${S}/><path d="M266 162 a14 14 0 0 0 28 0" ${S}/><line x1="280" y1="38" x2="280" y2="50" ${S}/>
<path d="M352 70 q14 12 0 30 M368 58 q24 24 0 54" ${S} stroke-width="2.5"/><path d="M208 70 q-14 12 0 30 M192 58 q-24 24 0 54" ${S} stroke-width="2.5"/>`,
};

/** Corrimiento horizontal para centrar cada figura. */
const SHIFT: Record<string, number> = { contrato: -36, codigo: -48, aceptado: -23, cita: -29, factura: -35, equipo: -25, aviso: 0, documentos: -24 };

export const ILLUSTRATIONS = Object.keys(ART) as Illustration[];
export type Illustration = "contrato" | "codigo" | "aceptado" | "cita" | "factura" | "equipo" | "aviso" | "documentos";

export function illustrationSvg(name: string) {
  const art = ART[name];
  if (!art) return null;
  // Lo que no trae relleno propio va sin relleno (si no, el SVG lo pinta de negro).
  const dx = SHIFT[name] ?? 0;
  const body = (scene + `<g stroke-width="3" transform="translate(${dx} 0)">${art}</g>`).replace(/<(path|line|circle|rect|polygon)\b(?![^>]*\bfill=)/g, '<$1 fill="none"');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ART_W}" height="${ART_H}" viewBox="0 0 ${ART_W} ${ART_H}">${body}</svg>`;
}

/** Corte diagonal entre dos secciones: arriba `top`, abajo `bottom`; `rise` sube hacia la derecha o la izquierda. */
export function slantSvg(top: string, bottom: string, rise: "l" | "r" = "r") {
  const pts = rise === "r" ? "0,40 600,0 600,40" : "0,0 600,40 0,40";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="40" viewBox="0 0 600 40"><rect width="600" height="40" fill="${top}"/><polygon points="${pts}" fill="${bottom}"/></svg>`;
}

const ICONS: Record<string, string> = {
  correo: `<rect x="6" y="11" width="36" height="26" rx="4"/><path d="M8 14 l16 12 l16 -12"/>`,
  whatsapp: `<path d="M24 7 a17 17 0 0 0 -14.6 25.6 L7 41 l8.6 -2.3 A17 17 0 1 0 24 7 z"/><path d="M18 17 c0 7 6 13 13 13 l2.5 -3 l-4 -2 l-2 2 c-2.5 -1 -5 -3.5 -6 -6 l2 -2 l-2 -4 z"/>`,
  web: `<circle cx="24" cy="24" r="17"/><path d="M7 24 h34 M24 7 c-7 8 -7 26 0 34 M24 7 c7 8 7 26 0 34"/>`,
  verificar: `<path d="M24 6 l15 5 v12 c0 10 -7 16 -15 19 c-8 -3 -15 -9 -15 -19 v-12 z"/><path d="M17 24 l5 5 l10 -10"/>`,
};

/** Icono de línea blanco (48 px) para el pie oscuro. */
export function iconSvg(name: string, color = "#ffffff") {
  const body = ICONS[name];
  if (!body) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
